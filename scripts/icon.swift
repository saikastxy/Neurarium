import AppKit
let set = URL(fileURLWithPath: CommandLine.arguments[1])
for n in [16,32,128,256,512] {
    for mul in [1,2] {
        let s = n * mul
        let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide:s, pixelsHigh:s, bitsPerSample:8, samplesPerPixel:4, hasAlpha:true, isPlanar:false, colorSpaceName:.deviceRGB, bytesPerRow:0, bitsPerPixel:0)!
        NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)
        let ctx=NSGraphicsContext.current!.cgContext
        ctx.scaleBy(x:CGFloat(s)/1024,y:CGFloat(s)/1024)
        let bg=NSBezierPath(roundedRect:NSRect(x:91,y:91,width:842,height:842),xRadius:190,yRadius:190)
        NSColor(white:0.07,alpha:1).setFill()
        ctx.saveGState()
        ctx.setShadow(offset:CGSize(width:0,height:-12),blur:22,color:CGColor(gray:0,alpha:0.45))
        bg.fill()
        ctx.restoreGState()
        NSGradient(starting:NSColor(white:0.21,alpha:1),ending:NSColor(white:0.045,alpha:1))!.draw(in:bg,angle:-65)
        NSColor(white:1,alpha:0.3).setStroke()
        bg.lineWidth=4; bg.stroke()
        ctx.translateBy(x:179,y:788)
        ctx.scaleBy(x:14.5,y:-14.5)
        ctx.setFillColor(CGColor(red:0.975,green:0.92,blue:0.135,alpha:1))
        for points in [[(0.0,35.0),(18,4),(27,4),(9,35)],[(14,35),(30,7),(34.6,15),(23,35)],[(28,35),(37,20),(46,35)]] {
            ctx.addLines(between:points.map{CGPoint(x:$0.0,y:$0.1)})
            ctx.closePath(); ctx.fillPath()
        }
        let name="icon_\(n)x\(n)"+(mul==1 ? "" : "@2x")+".png"
        try rep.representation(using:.png,properties:[:])!.write(to:set.appendingPathComponent(name))
    }
}
