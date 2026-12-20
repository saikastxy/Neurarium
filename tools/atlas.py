# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy==2.5.5", "nibabel==5.5.0", "scipy==1.18.1", "scikit-image==0.26.0"]
# ///
"""Rebuild the offline atlas. Run 'uv run tools/atlas.py' on an Apple Silicon Mac.
Only this preparation step needs the network, Python packages and a C++ compiler.
See assets/atlas/SOURCES.md for attribution, derivation and limitations.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile

import nibabel as nib
import numpy as np
import scipy.ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skimage.measure import marching_cubes

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'atlas'
FS = 'https://templateflow.s3.amazonaws.com/tpl-fsaverage/tpl-fsaverage_hemi-'
MNI = 'https://templateflow.s3.amazonaws.com/tpl-MNI152NLin2009cAsym/tpl-MNI152NLin2009cAsym_'
GIT = 'https://raw.githubusercontent.com/templateflow/'
LABEL = '_atlas-Desikan2006_seg-aparc_den-164k_desc-original_dseg.label.gii'
PIAL = '_den-164k_pial.surf.gii'
SOURCES = {
    'L.surf.gii': (FS+'L'+PIAL, '399e30743e7a96be11362c9e67a3654ebf72a8739a7452143ead8e9b3e8a4a1a'),
    'R.surf.gii': (FS+'R'+PIAL, '7f2d18ce10e6001ae14b98ef4da55ee894e598b66c348a66ae79b010e221fae0'),
    'L.label.gii': (FS+'L'+LABEL, 'c9d232617ef831e171825cd72bd0f3c19fde58dd876237130706b54a126457c3'),
    'R.label.gii': (FS+'R'+LABEL, '778d5d66819697f4e1d866dd401f89c78f5d15bee934ef5e4920d45397ed1d45'),
    'dkt.nii.gz': (MNI+'atlas-DKT31_res-2_dseg.nii.gz', 'c4a4a6ae74ec8394f1fa1abd577e083740e8eff9774b2b7a628b8a7ca2c95707'),
    'GM.nii.gz': (MNI+'res-1_label-GM_probseg.nii.gz', '662b18e83dddc554b19c621d9750af3454b54d4e103df03633eacced3884805a'),
    'WM.nii.gz': (MNI+'res-1_label-WM_probseg.nii.gz', 'b2f80e29f5a1ef55325215d1716ef611f5b1a3cd97b4a49ef4e9564e9564e945'),
    'fs-license.txt': (GIT+'tpl-fsaverage/93ff9dbf2779723572866d790a5dba00d8561861/LICENSE',
                       'e3a413cf9a54cf351fafa50605dfa717080d820e324172407f1b9f376ae2a139'),
    'mni-license.txt': (GIT+'tpl-MNI152NLin2009cAsym/ac5a17e6368325551b30894d33558c7330858505/LICENSE',
                        '034040c3ae006905f8052cef5bd387b6199d82d7d040207b28e404de6f4ccd17')
}

# Surface RAS (fsaverage) to approximate MNI152 RAS, FreeSurfer wiki question 8.
# https://surfer.nmr.mgh.harvard.edu/fswiki/CoordinateSystems
AFFINE = np.array([
    [ 0.9975, -0.0073,  0.0176, -0.0429],
    [ 0.0146,  1.0009, -0.0024,  1.5496],
    [-0.0130, -0.0093,  0.9971,  1.1840],
    [      0,       0,       0,       1]
])

# The integer keys are shared across hemispheres. 36 encodes the -1 medial wall.
CORTEX = [
    '未标注', '颞上沟两岸', '前扣带回尾侧部', '额中回尾侧部', '胼胝体', '楔叶', '内嗅皮层', '梭状回',
    '顶下小叶', '颞下回', '扣带回峡部', '枕叶外侧皮层', '外侧眶额皮层', '舌回', '内侧眶额皮层',
    '颞中回', '海马旁回', '中央旁小叶', '额下回盖部', '额下回眶部', '额下回三角部', '距状沟周围皮层',
    '中央后回', '后扣带回', '中央前回', '楔前叶', '前扣带回吻侧部', '额中回吻侧部', '额上回',
    '顶上小叶', '颞上回', '缘上回', '额极', '颞极', '颞横回', '岛叶', '内侧壁（未分区）'
]
# Labels 40+ are internal to this app. Last field is the list of DKT31 volume labels.
STRUCTURES = [
    ('cerebellum', '小脑', [6, 7, 45, 46, 630, 631, 632]),
    ('brainstem', '脑干', [16]),
    ('thalamus', '丘脑', [10, 49]),
    ('hippocampus', '海马', [17, 53]),
    ('amygdala', '杏仁核', [18, 54]),
    ('caudate', '尾状核', [11, 50]),
    ('putamen', '壳核', [12, 51]),
    ('pallidum', '苍白球', [13, 52]),
    ('accumbens', '伏隔核区', [26, 58]),
    ('ventralDC', '腹侧间脑区', [28, 60]),
]


def fetch(cache):
    cache.mkdir(exist_ok=True, parents=True)
    for name, (url, expected) in SOURCES.items():
        file = cache / name
        if not file.exists():
            subprocess.run(['curl','--fail','--location','--retry','3','--output',file,url], check=True)
        if hashlib.sha256(file.read_bytes()).hexdigest() != expected:
            raise ValueError(f'Unexpected file hash: {file}. Verify upstream version before rebuilding.')


def main_component(field, level):
    lab, count = ndi.label(field >= level)
    if count == 0:
        raise ValueError('Empty region')
    keep = lab == (np.argmax(np.bincount(lab.ravel())[1:]) + 1)
    field[(lab > 0) & ~keep] = 0
    field[ndi.binary_fill_holes(keep) & ~keep] = 1
    return field


def neighbors(f, n):
    a, b = f.ravel(), np.roll(f, -1, axis=1).ravel()
    graph = coo_matrix((np.ones(len(a)), (a, b)), shape=(n,n)).tocsr()
    return graph.multiply(1 / np.maximum(1, graph.sum(axis=1).A)).tocsr()


def from_volume(field, threshold, transform, iterations):
    field = main_component(field, threshold)
    p, f, _, _ = marching_cubes(field, threshold, allow_degenerate=False)
    p = nib.affines.apply_affine(transform, p)
    # Mild Taubin smoothing reduces voxel stepping while keeping gross volume.
    graph = neighbors(f, len(p))
    for _ in range(iterations):
        for amount in (.5, -.52):
            p += amount * (graph @ p - p)
    return p, f


def volume_parts(cache):
    labels = nib.load(cache / 'dkt.nii.gz')
    grid = np.asanyarray(labels.dataobj)
    gm, wm = (nib.load(cache / f'{k}.nii.gz') for k in ('GM','WM'))
    tissue = gm.get_fdata(dtype=np.float32) + wm.get_fdata(dtype=np.float32)
    for code, (key, name, ids) in enumerate(STRUCTURES, 40):
        pts, faces = [], []
        if key == 'cerebellum':
            # DKT supplies the spatial mask and the MNI 1 mm tissues refine its contour.
            crop = np.s_[26:166, 24:119, 0:95]
            transform = gm.affine.copy()
            transform[:3,3] += [s.start for s in crop]
            bounds = ndi.affine_transform(np.isin(grid, ids).astype('f'),
                    np.linalg.inv(labels.affine) @ transform, output_shape=tissue[crop].shape)
            field = np.minimum(ndi.gaussian_filter(tissue[crop], .80),
                               2.1 * ndi.gaussian_filter(bounds, 1.5))
            # Remove narrow bridges between folds before extracting a closed surface.
            ball = np.sum((np.indices([7,7,7])-3)**2, axis=0) <= 9
            field = ndi.grey_opening(field, footprint=ball)
            p, f = from_volume(field, .89, transform, 14)
            pts.append(p)
            faces.append(f)
        else:
            for label in ids:
                # Extract each side separately to avoid bridges at the midline.
                x = np.argwhere(grid == label)
                low, high = x.min(axis=0)-4, x.max(axis=0)+5
                sub = np.zeros(high-low, np.float32)
                sub[tuple((x-low).T)] = 1
                step = 2 if key == 'brainstem' else 3
                zoom = (np.array(sub.shape)-1)*step+1
                field = ndi.zoom(sub, zoom/np.array(sub.shape), order=3)
                field = ndi.gaussian_filter(field, .6*step)
                transform = labels.affine.copy()
                transform[:3,3] += transform[:3,:3] @ low
                transform[:3,:3] /= step
                p, f = from_volume(field, .43, transform, 7)
                faces.append(f+sum(map(len, pts)))
                pts.append(p)
        p = np.concatenate(pts)
        yield key, name, p, np.concatenate(faces), np.full(len(p),code,'u1'), code>41


def build_meshes(cache):
    for side, name in [('L','左半球'), ('R','右半球')]:
        p, f = nib.load(cache / f'{side}.surf.gii').agg_data()
        label = nib.load(cache / f'{side}.label.gii').agg_data()
        assert len(p) == len(label) == 163842
        assert set(np.unique(label)) <= set(range(-1,36))
        yield side.lower()+'h', name, nib.affines.apply_affine(AFFINE, p), f, np.where(label<0,36,label), False
    yield from volume_parts(cache)


def bake(exe, meshes):
    vertices, triangles, normals = [], [], []
    for p, f in meshes:
        a, b, c = p[f].transpose((1,0,2))
        normal = np.cross(b-a, c-a).astype(np.float64)
        n = np.zeros(p.shape)
        for col in f.T:
            np.add.at(n, col, normal)
        n /= np.maximum(np.linalg.norm(n,axis=1,keepdims=True), 1.e-12)
        triangles.append(f + sum(map(len,vertices)))
        vertices.append(p)
        normals.append(n)
    p = np.concatenate(vertices).astype('<f4')
    n = np.concatenate(normals).astype('<f4')
    f = np.concatenate(triangles).astype('<u4')
    data = struct.pack('<II',len(p),len(f)) + p.tobytes() + n.tobytes() + f.tobytes()
    output = subprocess.run([exe], input=data, stdout=subprocess.PIPE, check=True)
    values = np.frombuffer(output.stdout, dtype='<f4')
    assert len(values) == len(p) and values.min()>=0 and values.max()<=1
    offset = 0
    for p, f in meshes:
        v = values[offset:offset+len(p)]
        graph = neighbors(f, len(p))
        for _ in range(2):
            v = .48*v + .52*(graph @ v)
        yield np.round(255*v).astype('u1')
        offset += len(p)


def validated_faces(p, f, components):
    """Require a closed orientable surface per anatomical part and outward winding."""
    assert np.isfinite(p).all() and f.min() >= 0 and f.max() < len(p)
    a, b, c = p[f].transpose((1,0,2))
    assert np.linalg.norm(np.cross(b-a,c-a),axis=1).min() > 1.e-6
    edges = f.ravel(), np.roll(f,-1,axis=1).ravel()
    graph = coo_matrix((np.ones(f.size), edges),shape=(len(p),len(p))).tocsr()
    count, labels = connected_components(graph, directed=False)
    assert count == components and graph.nnz == f.size and (graph-graph.T).nnz == 0
    assert len(p) - graph.nnz//2 + len(f) == 2*count
    signed = np.einsum('ij,ij->i',a,np.cross(b,c))
    volume = np.bincount(labels[f[:,0]], signed)/6
    assert np.all(volume>0) or np.all(volume<0)
    return f if volume[0]>0 else f[:,::-1]


def build(cache):
    fetch(cache)
    OUT.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(cache / 'fs-license.txt', OUT / 'LICENSE-FreeSurfer.txt')
    shutil.copyfile(cache / 'mni-license.txt', OUT / 'LICENSE-MNI.txt')
    labels = {k:v for k,v in enumerate(CORTEX) if k != 4}
    labels.update({k:name for k,(_,name,_) in enumerate(STRUCTURES,40)})
    index = dict(space='Approximate MNI152 RAS, mm', labels=labels, parts=[])
    models = []
    for key, name, p, f, label, deep in build_meshes(cache):
        f = validated_faces(p, f, components=2 if deep else 1)
        assert set(np.unique(label)) <= labels.keys()
        print(key, len(p), len(f), p.min(0).round(1), p.max(0).round(1), flush=True)
        part = dict(id=key, name=name, deep=deep, vertices=len(p), faces=len(f),
                    file=key+'.bin', labels=key+'.labels', ao=key+'.ao')
        index['parts'].append(part)
        (OUT / part['file']).write_bytes(p.astype('<f4').tobytes() + f.astype('<u4').tobytes())
        label.astype('u1').tofile(OUT / part['labels'])
        models.append((p, f))

    with tempfile.TemporaryDirectory() as tmp:
        exe = Path(tmp)/'ao'
        subprocess.run(['c++','-std=c++17','-O3',ROOT/'tools/atlas_ao.cpp','-o',exe], check=True)
        for section in [slice(None,4), slice(4,None)]:
            for part, scalar in zip(index['parts'][section], bake(exe,models[section]), strict=True):
                print(part['id'], 'ambient visibility', np.percentile(scalar,[5,25,50,75,95]), flush=True)
                scalar.tofile(OUT / part['ao'])
    (OUT / 'index.json').write_text(json.dumps(index, ensure_ascii=False, indent=2)+'\n')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--cache', type=Path, help="Optional cache directory for the original templates")
    args = cli.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        build(args.cache or Path(tmp))
