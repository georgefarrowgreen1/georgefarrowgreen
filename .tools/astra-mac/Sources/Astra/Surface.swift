import Foundation
import Metal

// Generate a seamless 2K surface atlas on the GPU once on demand. The four
// channels have the same meaning as the WebGL material's grain texture.
enum Surface {
  static func make() throws -> Data {
    let size = 2048
    guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue(),
      let buffer = device.makeBuffer(length: size * size * 4, options: .storageModeShared)
    else { throw CocoaError(.featureUnsupported) }
    let source = """
      #include <metal_stdlib>
      using namespace metal;
      float hash21(uint2 p){
          uint n=(p.x*733279u)^(p.y*836761u);
          n=(n^(n>>16))*0x45d9f3bu;
          return float(n^(n>>16))/4294967296.0;
      }
      float cloud(float2 pos){
          float a=.49,h=0.;
          for(uint n=8;n<=1024;n*=2){
              float2 t=pos*float(n),f=fract(t);
              uint2 p=uint2(floor(t));
              f=f*f*(3.-2.*f);
              h+=a*mix(mix(hash21(p&(n-1)),hash21((p+uint2(1,0))&(n-1)),f.x),
                       mix(hash21((p+uint2(0,1))&(n-1)),hash21((p+1)&(n-1)),f.x),f.y);
              a*=.53;
          }
          return h;
      }
      kernel void surface(device uchar4 *tex [[buffer(0)]],uint2 id [[thread_position_in_grid]]){
          float2 p=float2(id)/2048.;
          float h=cloud(p);
          float u=cloud(p+float2(.001,0))-h;
          float v=cloud(p+float2(0,.001))-h;
          tex[id.y*2048+id.x]=uchar4(saturate(float4(h,hash21(id),.5+10.*u,.5+10.*v))*255.);
      }
      """
    let library = try device.makeLibrary(source: source, options: nil)
    guard let fn = library.makeFunction(name: "surface"), let commands = queue.makeCommandBuffer(),
      let encoder = commands.makeComputeCommandEncoder()
    else { throw CocoaError(.featureUnsupported) }
    let pipeline = try device.makeComputePipelineState(function: fn)
    encoder.setComputePipelineState(pipeline)
    encoder.setBuffer(buffer, offset: 0, index: 0)
    encoder.dispatchThreads(
      MTLSize(width: size, height: size, depth: 1),
      threadsPerThreadgroup: MTLSize(width: 16, height: 16, depth: 1))
    encoder.endEncoding()
    commands.commit()
    commands.waitUntilCompleted()
    if let error = commands.error { throw error }
    return Data(bytes: buffer.contents(), count: buffer.length)
  }
}
