import XCTest
import AppKit
import CoreGraphics

// Pixel references for only the three documented pose icons, in points. These
// were cropped from the original Device Hub capture, run 47921283389.
private let reference = Array(Data(base64Encoded: "/////////////////////////////////////////////////////////////////////5x5eXl5eXl+qPz/////////////////DDxPT09PT0oRTv////////////////8LoMDAwMDAgKYA4////////////////wugwMDAwLYrtQbI////////////////DKDAwMDAwMDACMf///////////////8MoMDAwMDAwMAIx////////////////wygwMDAwMDAwAjH////////////////DKDAwMDAwMDACMf///////////////8MoMDAwMDAwMAIx////////////////wygwMDAwMDAwAjH////////////////DKDAwMDAwMDACMf///////////////8LoMCBXFxnwLwC0////////////////wt/n4x9fYSbVBf4////////////////NQwMDAwMDBE6xv//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////4XFoirPb/P///dy0i2hv3v////////86HFU8GAAGKisHABc8VR40/////////wyQwMDAuaKLi6G4wMDAlQb/////////CZvAwMDAwMDAwMDAwMCfAv////////8Jm8DAwMDAwMDAwMDAwJ8C/////////wmbwMDAwMDAwMDAwMDAnwL/////////CZvAwMDAwMDAwMDAwMCfAv////////8Jm8DAwMDAwMDAwMDAwJ8C/////////wmbwMDAwMDAwMDAwMDAnwL/////////CZvAwMDAwMDAwMDAwMCfAv////////8Jm8DAwMDAwMDAwMDAwJ8C/////////wqWwMDAwMCysb/AwMDAmwP/////////JzyEb1AtCQAACSxPboRAIP////////+7MypMdZ3F7O3GnnZNKjG3////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////wYV5eXl5eXl5eXl5eY3Y/////////5IDQk9PT09PT09PT09PNAbH////////J33AwMDAwMDAwMDAwMDAT2P///////8Mn8DAwMDAwMDAwMDAwMB2SP///////wygwMDAwMDAwMDAwMDAwHhH////////DKDAwMDAwMDAwMDAwMDAeEf///////8MoMDAwMDAwMDAwMDAwMB4R////////wygwMDAwMDAwMDAwMDAwHhH////////DKDAwMDAwMDAwMDAwMDAeEf///////8MoMDAwMDAwMDAwMDAwMB4R////////wygwMDAwMDAwMDAwMDAwHhH////////F5bAwMC/X1xcXHTAwMDAbFP///////9UMJWfn5+BfX19iJ+fn4oVj////////+ZUGAwMDAwMDAwMDAwMIHH6////////////////////////////////////////////////////////////////////////////////////////////////")!)
private let hubID = "com.apple.dt.Devices"

private struct PoseTarget {
    let point: CGPoint
    let selected: Int
}
// Exact 200 x 16 reference for the full selected canvas title, independently
// identical in both original Mac screenshots (47921283389 and 47924156930).
// Enforce every solid dark/light pixel; only antialiasing pixels are ignored.
private let titleDark = [UInt8](Data(base64Encoded:"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAACAAAAAABhkEQ8HA4PA+AEAAAAAYAAAAAPAgAAQAAAYZhEZjITGYMwAAAAgAGAAAAADOAAAEAAAGGcRAIjARGDGSSEYcMBiQkCEgwiGEhBCEBhnkQEIQMBgxnEjJmMgY2NiZwMMiRsRMzAYZJEHGEOAwMRBMgYiMGIiJiYDDJgRkBMgGGRxAYhAQYD4QRI+I/BiIifmAwyPEZDxIAhEcQCIwGMAwEEUZiIAYiImBgMIgZGREWAMxDEZjIzGAMBBHGYzMGIiIiYDOJmbETDAB4QRDwcDh+DAQQwyEOBiIiHGA8CPFhHQwAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==")!)
private let titleWhite = [UInt8](Data(base64Encoded:"/////////////////////////////////////////////////////////////////////////////////////////////////////////////////P////////////4//8f//+eRxGBweDg/A/z//5//n/////wOP//H///nkMRgcDAQHwH///+P/5/////8B///x///55BERiMzEZ85BIzBBh+YGBw4POIwwMYIx+eQRHhjHD8fOQSMgQQPmAgIGDziIEBEAM/nkARwZxw+HwEcyPmIz5iIiIn88iPGR8SP5xEEfCMfHD8DHMGBiAeZiYgJ/OIgRkYED+MRhEYjMxh/HxzBiYj/mYmJ+fziOEZERh/gEYRAMDAQHz8c4YGED5mJiAn8BiBARAYf8DHEYHB4MA8/HOOBxg+ZiYwZ/A4gQMYGH////////////////////////////8///j/////////////////////////////P//w/////////////////////////////z//8/w==")!)
private func identify(_ image: CGImage, size: CGSize) throws -> PoseTarget? {
    let w=Int(size.width),h=Int(size.height)
    guard w>=800 && h>=600 && w<=3000 && h<=2200 && reference.count==3*23*19 else {return nil}
    var pixels=[UInt8](repeating:0,count:w*h*4)
    guard pixels.withUnsafeMutableBytes({ buf -> Bool in
        guard let cg=CGContext(data:buf.baseAddress,width:w,height:h,bitsPerComponent:8,bytesPerRow:w*4,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue) else {return false}
        cg.interpolationQuality = .high
        cg.draw(image,in:CGRect(x:0,y:0,width:CGFloat(w),height:CGFloat(h)));return true
    }) else {return nil}
    var matches=[(Int,Int,Int,Int)]()
    for flipped in [false,true] {
        func offset(_ x:Int,_ y:Int)->Int { ((flipped ? h-1-y : y)*w+x)*4 }
        func ink(_ x:Int,_ y:Int)->Int {let k=offset(x,y);return Int(min(pixels[k],min(pixels[k+1],pixels[k+2])))}
        var titles=0
        for y in 20..<min(h/4,170) {
            for x in (w/8)..<(w-200) {
                if ink(x+79,y+3)>=128 || ink(x+41,y+6)>=128 || ink(x+167,y+7)>=128 || ink(x+49,y+9)>=128 || ink(x+94,y+10)>=128 || ink(x+167,y+11)>=128 {continue}
                var same=true
                outer: for dy in 0..<16 {
                    for dx in 0..<200 {
                        let i=dy*25+dx/8, bit=UInt8(128 >> (dx%8)), v=ink(x+dx,y+dy)
                        if (titleDark[i]&bit != 0 && v>=128) || (titleWhite[i]&bit != 0 && v<128) {
                            same=false;break outer
                        }
                    }
                }
                if same {titles+=1}
            }
        }
        guard titles==1 else {continue}
        // Match the complete cluster at any position in the lower canvas.
        // A selected icon is blue; templates compare min(R,G,B), so the same
        // outlines are recognised in both the selected and neutral state.
        for y in (h/2)..<(h-9) {
            for x in (w/4+46)..<(w-46) {
                if ink(x-34,y-6)>180 || ink(x+34,y-6)>170 || ink(x+34,y+6)>190 || ink(x-17,y)<225 {continue}
                var score=0, active=[Int](),ok=true
                for k in 0..<3 {
                    let cx=x+(k-1)*34
                    var sum=0,blue=0
                    for yy in -9...9 {
                        for xx in -11...11 {
                            let ix=offset(cx+xx,y+yy)
                            let rv=Int(pixels[ix]),gv=Int(pixels[ix+1]),bv=Int(pixels[ix+2])
                            sum += abs(min(rv,min(gv,bv))-Int(reference[k*437+(yy+9)*23+xx+11]))
                            if bv-rv>44 && bv-gv>16 {blue+=1}
                        }
                    }
                    if sum>437*20 {ok=false;break}
                    score+=sum
                    if blue>=55 {active.append(k)}
                }
                if ok && active.count==1 {matches.append((score,x,y,active[0]))}
            }
        }
    }
    matches.sort{$0.0<$1.0}
    guard let b=matches.first,!matches.contains(where:{abs($0.1-b.1)>2 || abs($0.2-b.2)>2 || $0.3 != b.3}) else {
        print("No unique pose cluster; candidate count \(matches.count)");return nil
    }
    return PoseTarget(point:CGPoint(x:CGFloat(b.1),y:CGFloat(b.2)),selected:b.3)
}

final class HubAction: XCTestCase {
    @MainActor private func press(_ opening:Bool) throws {
        continueAfterFailure=false
        let instances=NSRunningApplication.runningApplications(withBundleIdentifier:hubID)
        guard instances.count==1, let initial=instances.first, let bundle=initial.bundleURL?.resolvingSymlinksInPath(), bundle.lastPathComponent=="DeviceHub.app", Bundle(url:bundle)?.bundleIdentifier==hubID else {return XCTFail("Expected one Device Hub")}
        guard CGDisplayIsMain(CGMainDisplayID()) != 0 && NSScreen.screens.count==1 else {return XCTFail("Expected one dedicated display")}
        // The bundle-ID proxy could report .runningForeground yet fail its
        // first snapshot for Xcode's nested app. Launch the exact installed
        // bundle under XCTest, then re-identify the device from its new window.
        let ui=XCUIApplication()
        guard ui.state != .notRunning else { return XCTFail("The primary Device Hub is not running") }
        ui.activate()
        guard ui.wait(for:.runningForeground,timeout:15), let app=NSWorkspace.shared.frontmostApplication,
              app.bundleIdentifier==hubID, app.bundleURL?.resolvingSymlinksInPath()==bundle,
              NSRunningApplication.runningApplications(withBundleIdentifier:hubID).count==1 else {return XCTFail("XCTest did not launch the expected Device Hub")}
        let timeout=Date().addingTimeInterval(8)
        while NSWorkspace.shared.frontmostApplication?.processIdentifier != app.processIdentifier && Date()<timeout {
            RunLoop.current.run(until:Date().addingTimeInterval(0.12))
        }
        func front()->Bool { NSWorkspace.shared.frontmostApplication?.processIdentifier==app.processIdentifier }
        guard front() else {return XCTFail("Device Hub is not foreground; no click")}
        let bounds=CGDisplayBounds(CGMainDisplayID())
        var screen=XCUIScreen.main.screenshot()
        var identifiedPose:PoseTarget?
        let deadline=Date().addingTimeInterval(24)
        repeat {
            guard front() else {return XCTFail("Device Hub lost foreground; no click")}
            screen=XCUIScreen.main.screenshot()
            if let bitmap=screen.image.cgImage(forProposedRect:nil,context:nil,hints:nil) {identifiedPose=try identify(bitmap,size:bounds.size)}
            if identifiedPose != nil {break}
            RunLoop.current.run(until:Date().addingTimeInterval(0.65))
        } while Date()<deadline
        let att=XCTAttachment(screenshot:screen);att.name="Dedicated Device Hub before";att.lifetime = .keepAlways;add(att)
        let before=try XCTUnwrap(identifiedPose,"Selected Duo and three pose icons were not verified")
        let expected=opening ? 0 : 2, target=opening ? 2 : 0
        guard before.selected==expected && front() else {return XCTFail("Unexpected pose or changed foreground; no click")}
        let point=CGPoint(x:bounds.minX+before.point.x+CGFloat((target-1)*34),y:bounds.minY+before.point.y)
        // Resolve against the actual Device Hub, not against our test host or
        // another desktop application. XCTest performs the sole button click.
        guard ui.state == .runningForeground && front() else {return XCTFail("Device Hub is not the foreground XCTest application; no click")}
        let origin=ui.coordinate(withNormalizedOffset:CGVector(dx:0,dy:0))
        let base=origin.screenPoint
        guard base.x.isFinite && base.y.isFinite && bounds.contains(point) else {return XCTFail("Cannot bind the verified location to Device Hub; no click")}
        let hit=origin.withOffset(CGVector(dx:point.x-base.x,dy:point.y-base.y))
        let resolved=hit.screenPoint
        guard abs(resolved.x-point.x)<=1 && abs(resolved.y-point.y)<=1 && front() else {return XCTFail("Resolved Device Hub coordinate changed; no click")}
        // Resolving coordinates can take time. Confirm the same titled canvas,
        // same three controls, selected pose and location immediately before use.
        let current=XCUIScreen.main.screenshot()
        let latest=try XCTUnwrap(current.image.cgImage(forProposedRect:nil,context:nil,hints:nil))
        let confirmed=try XCTUnwrap(try identify(latest,size:bounds.size),"Target canvas changed before click")
        guard confirmed.selected==expected && abs(confirmed.point.x-before.point.x)<=1 && abs(confirmed.point.y-before.point.y)<=1 && front() else {return XCTFail("Foreground or pose changed; no click")}
        hit.click()
        print("Clicked verified Device Hub pose icon \(target); CoreDevice checks the native screen.")
    }
    @MainActor func testOpen() throws {try press(true)}
    @MainActor func testClose() throws {try press(false)}
}
