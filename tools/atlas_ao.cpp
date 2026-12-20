// Offline, deterministic ambient visibility baker. Input: number of points and
// triangles (two uint32), XYZ positions and normals (float32), indices (uint32).
// Output: one float per vertex. No diffuse light direction is baked into the mesh.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>

struct Point { float x, y, z; };
struct Tri { uint32_t i, j, k; };
float dot(Point a, Point b) { return a.x*b.x + a.y*b.y + a.z*b.z; }

constexpr int side = 1280;
constexpr float density = 5.0f;  // pixels / mm
constexpr int directions = 160;
constexpr float center = (side-1)*0.5f;

int main() {
    uint32_t nv, nf;
    if (fread(&nv,4,1,stdin) != 1 || fread(&nf,4,1,stdin) != 1) return 2;
    std::vector<Point> p(nv), n(nv), projected(nv);
    std::vector<Tri> triangles(nf);
    if (fread(p.data(), sizeof(Point), nv, stdin) != nv ||
        fread(n.data(), sizeof(Point), nv, stdin) != nv ||
        fread(triangles.data(), sizeof(Tri), nf, stdin) != nf) return 2;
    std::vector<float> depth(side*side), total(nv), visibility(nv);

    // Full-sphere Fibonacci sampling. Rasterize one orthographic shadow map at
    // a time and integrate unoccluded irradiance with cosine weighting.
    for (int i=0; i<directions; i++) {
        float z = 1.0f-(2*i+1.0f)/directions, phi = i*2.399963229728653;
        float c = cosf(phi), s = sinf(phi), r = sqrtf(1-z*z);
        Point w{r*c,r*s,z}, u{-s,c,0}, v{-c*z,-s*z,r};
        for (int j=0; j<nv; j++) {
            Point q=p[j];
            q.y+=17;
            projected[j]={dot(q,u)*density+center,dot(q,v)*density+center,dot(q,w)};
        }
        std::fill(depth.begin(), depth.end(), -1.e5f);
        for (const Tri &f: triangles) {
            Point a=projected[f.i], b=projected[f.j], c=projected[f.k];
            float x1=b.x-a.x, y1=b.y-a.y, x2=c.x-a.x, y2=c.y-a.y;
            float area=x1*y2-x2*y1;
            if (area<=1.e-6f) continue;
            int xmin=ceilf(std::min({a.x,b.x,c.x})), xmax=std::max({a.x,b.x,c.x});
            int ymin=ceilf(std::min({a.y,b.y,c.y})), ymax=std::max({a.y,b.y,c.y});
            if (xmin<0 || ymin<0 || xmax>=side || ymax>=side) return 3;
            float zb=(b.z-a.z)/area, zc=(c.z-a.z)/area;
            for (int y=ymin; y<=ymax; y++) {
                float odd=(y-a.y)*x2, even=(y-a.y)*x1;
                for (int x=xmin; x<=xmax; x++) {
                    float m=(x-a.x)*y2-odd, h=even-(x-a.x)*y1;
                    if (m>=0 && h>=0 && m+h<=area) {
                        float &d=depth[y*side+x];
                        d=std::max(d,a.z+m*zb+h*zc);
                    }
                }
            }
        }
        for (int j=0; j<nv; j++) {
            float cosine=dot(n[j],w);
            if (cosine<=0) continue;
            Point q=projected[j];
            int x=int(q.x+.5f), y=int(q.y+.5f);
            float localBias=.11f+.14f/std::max(.18f,cosine);
            total[j]+=cosine;
            if (q.z+localBias>=depth[y*side+x]) visibility[j]+=cosine;
        }
    }
    for (int j=0; j<nv; j++) visibility[j]/=std::max(1.e-6f,total[j]);
    return fwrite(visibility.data(),4,nv,stdout)==nv ? 0 : 4;
}
