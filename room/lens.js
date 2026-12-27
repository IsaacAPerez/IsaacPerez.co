// Resolve the walkable view once, after mirrors. All distances are metres.
// No previous frames: a pan or a change of desk height cannot leave a trail.
window.createRoomLens = function (gl, compile) {
  'use strict';
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, `#version 300 es
    out vec2 uv;
    void main() {
      uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(uv*2.-1., 0., 1.);
    }`));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    precision highp sampler2D;
    in vec2 uv;
    uniform sampler2D uScene, uDepth;
    uniform vec2 uPixel, uExtent;
    uniform float uInspect;
    out vec4 outColor;

    vec3 position(vec2 coord) {
      // Reciprocal depth for the same .025..60 m projection as the main pass.
      float distance = 1. / mix(40.,1./60.,textureLod(uDepth,coord,0.).x);
      return vec3((coord*2.-1.)*uExtent, -1.)*distance;
    }
    float noise(vec2 p) {
      return fract(52.982 * fract(dot(p,vec2(.06711056,.00583715))));
    }
    // Short-range occlusion grounds the moving objects and softens junctions
    // between meshes. Use the nearer gradient at a silhouette, and reject
    // adjacent surfaces far away in depth (e.g. a chair seen against a wall).
    float contact(vec3 p) {
      vec2 dx = vec2(uPixel.x,0.), dy = vec2(0.,uPixel.y);
      vec3 a = position(uv+dx)-p, b = p-position(uv-dx);
      vec3 c = position(uv+dy)-p, d = p-position(uv-dy);
      vec3 n = cross(abs(a.z)<abs(b.z)?a:b, abs(c.z)<abs(d.z)?c:d);
      n *= inversesqrt(max(1e-17,dot(n,n)));
      float angle = 6.283185 * noise(gl_FragCoord.xy);
      vec2 dir = vec2(cos(angle),sin(angle));
      float occ = 0.;
      vec2 radius = .145 / (2.*uExtent * max(.42,-p.z));
      for(int i=0;i<12;i++) {
        float f = (float(i)+1.)/12.;
        vec2 at = uv + dir * (radius*f*f + 1.75*uPixel);
        vec3 v = position(at) - p;
        float d2 = dot(v,v);
        occ += max(0., dot(n,v)*inversesqrt(d2+.000002)-.11) * (1. - smoothstep(.002,.038,d2));
        dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
      }
      return min(.40,occ*.085);
    }
    void main() {
      vec3 center = textureLod(uScene,uv,0.).rgb;
      vec3 shortBlur = textureLod(uScene,uv,1.15).rgb;
      vec3 bloom = textureLod(uScene,uv,3.1).rgb*.48 + textureLod(uScene,uv,4.8).rgb*.52;
      float soft = smoothstep(.54,.96,max(bloom.r,max(bloom.g,bloom.b)));
      vec3 p = position(uv);
      float shade = contact(p);
      vec3 film = mix(center,shortBlur,.105) * (1.-shade);
      // A held model is centred 12 cm from the lens. Let the much more
      // distant room fall out of focus using the existing downsample chain.
      if (uInspect > .0) {
        float amount = uInspect * smoothstep(.21,.66,-p.z);
        film = mix(film, textureLod(uScene,uv,2.68).rgb*(1.-shade), .96*amount);
      }
      film += .145 * soft * (1.-film) * bloom;
      // Gentle highlight diffusion, corner falloff and a fine, stationary grain.
      vec2 d = uv*2.-1.;
      film *= 1.029 - .071 * dot(d,d);
      film = (film-.45)*1.045+.45;
      film += (noise(gl_FragCoord.yx)-.5)*.011;
      outColor = vec4(film,1.);
    }`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const uniform = key => gl.getUniformLocation(program,'u'+key);
  const inspect = uniform('Inspect');
  const scene = uniform('Scene'), depth = uniform('Depth'), pixel = uniform('Pixel'), extent = uniform('Extent');
  const samplesFor = type => Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, type, gl.SAMPLES));
  const samples = samplesFor(gl.RGBA8).find(n => n > 1 && n <= 4 && samplesFor(gl.DEPTH_COMPONENT24).includes(n));
  let w = 0, h = 0, ready = false;
  let target, aa, albedo, z, colorBuffer, depthBuffer;
  function allocate(width,height) {
    if (target) {
      gl.deleteTexture(albedo); gl.deleteTexture(z); gl.deleteFramebuffer(target);
      gl.deleteFramebuffer(aa); gl.deleteRenderbuffer(colorBuffer); gl.deleteRenderbuffer(depthBuffer);
    }
    w = width; h = height;
    target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    function attachment(type, format, levels, filter) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texStorage2D(gl.TEXTURE_2D,levels,format,w,h);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,levels===1 ? gl.NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,type,gl.TEXTURE_2D,t,0);
      return t;
    }
    albedo = attachment(gl.COLOR_ATTACHMENT0,gl.RGBA8,Math.min(6,1+Math.floor(Math.log2(Math.max(w,h)))),gl.LINEAR_MIPMAP_LINEAR);
    z = attachment(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24,1,gl.NEAREST);
    ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    // Keep the native antialiased path if the device cannot allocate both targets.
    if (samples && ready) {
      aa = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,aa);
      function buffer(type, format) {
        const obj = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER,obj);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,w,h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,type,gl.RENDERBUFFER,obj);
        return obj;
      }
      colorBuffer = buffer(gl.COLOR_ATTACHMENT0,gl.RGBA8);
      depthBuffer = buffer(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24);
      ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    }
  }
  function begin(width,height) {
    if (!samples || width*height > 3300000) return false;
    if (w !== width || h !== height) allocate(width,height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ready ? aa : null);
    return ready;
  }
  function finish(projection, fade = 0) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,aa);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,target);
    gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,albedo); gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,z);
    gl.uniform1f(inspect,fade);
    gl.uniform1i(scene,0); gl.uniform1i(depth,1);
    gl.uniform2f(pixel,1/w,1/h); gl.uniform2f(extent,1/projection[0],1/projection[5]);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.activeTexture(gl.TEXTURE0);
  }
  return { begin, finish, get active() { return ready; } };
};
