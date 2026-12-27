// Metre-scale material detail for the room fragment shader. The repeating
// RGB channels store independent timber, carpet and plaster fields.
window.ROOM_INTERIOR_GLSL = `
  uniform sampler2D uInteriorTexture;

  // A stable cut from the timber field for each plank. Avoid trigonometric
  // hashes, which can vary between mobile GPUs.
  vec3 boardSample(vec2 id) {
    vec3 h = fract(id.xyx * vec3(.1031, .11369, .13787));
    h += dot(h, h.yzx + 19.19);
    return fract((h.xxy + h.yzz) * h.zyx);
  }

  // Rough surfaces need visible relief under baked diffuse illumination,
  // even in deep shade. Derive the slopes one texel apart at the active
  // mip level, allowing relief to fade gently with distance.
  vec3 reliefField(vec2 st, vec3 channel) {
    float height = dot(texture(uInteriorTexture, st).rgb, channel);
    float a = dot(textureOffset(uInteriorTexture, st, ivec2(1, 0)).rgb, channel);
    float b = dot(textureOffset(uInteriorTexture, st, ivec2(0, 1)).rgb, channel);
    return vec3(height - .5, height - a, height - b);
  }

  void interiorFinish(int kind, vec3 pos, inout vec3 base, inout vec3 normal, inout float roughness) {
    if (kind == 1) {
      // Long edges run parallel to the desk. Keep each soft bevel about a
      // millimetre wide without drawing dark one-pixel lines in the distance.
      vec2 board = vec2(1.33, .154);
      vec2 p = pos.xz + vec2(.17, .029);
      vec2 w = max(fwidth(p), vec2(.0001));
      vec2 cell = p / board;
      cell.x += floor(cell.y) * .41421;
      vec3 cut = boardSample(floor(cell));
      vec2 dist = (fract(cell) - .5) * board;
      vec2 gap = .5 * board - abs(dist);
      vec2 spread = .0012 + w * .63;
      vec2 joint = (1. - smoothstep(vec2(0.), spread, gap)) * (.0012 / spread);
      // Derivatives precede the board offsets to keep the mip level correct
      // on either side of each joint.
      vec2 st = p / vec2(1.66, .68);
      vec2 dx = dFdx(st), dy = dFdy(st);
      st += cut.xy;
      float wood = textureGrad(uInteriorTexture, st, dx, dy).r;
      float across = textureGradOffset(uInteriorTexture, st, dx, dy, ivec2(0, 2)).r;
      float tone = cut.z - .5;
      float figure = wood - .5;
      base = vec3(.072, .039, .023) * (1. + figure * vec3(1.79, 1.67, 1.54));
      base *= (1. + tone * vec3(.82, .78, .69)) * (1. - .62 * max(joint.x, joint.y));
      normal.xz += sign(dist) * joint * .15 + vec2(.009 * figure, .135 * (wood - across));
      normal = normalize(normal);
      roughness = .352 - .125 * figure + .05 * tone + .095 * joint.y;
    } else if (kind == 2 || kind == 3) {
      bool ceiling = kind == 3;
      vec2 st = ceiling ? pos.xz : (abs(normal.z) > .7 ? pos.xy : pos.zy);
      vec3 h = reliefField(st * (ceiling ? .74 : 1.21), vec3(0, 0, 1));
      float scale = ceiling ? 1. : .37;
      base *= 1. + scale * dot(h, vec3(.255, -.27, .16));
      vec3 slope = ceiling ? vec3(h.y, 0., h.z)
                           : (abs(normal.z) > .7 ? vec3(h.yz, 0.) : vec3(0., h.zy));
      normal = normalize(normal + .68 * scale * slope);
      roughness = .84 - .07 * h.x;
    } else if (kind == 4) {
      // Dense ivory loop pile with broad, low-contrast changes in nap.
      vec3 h = reliefField(pos.xz * 1.04, vec3(0, 1, 0));
      float nap = texture(uInteriorTexture, pos.zx * .47).g - .5;
      base = vec3(.5, .395, .305) * max(.15, 1. + dot(h, vec3(1.1, -.255, .19)) + .35 * nap);
      base *= .66 + .34 * max(0., normal.y);
      normal = normalize(normal + vec3(h.y, 0., h.z) * .78);
      roughness = .925;
    } else if (kind == 5) {
      // pos.y is relative to the moving top. Retain the existing oak scan.
      vec2 st = vec2(pos.x * .84, (pos.z + pos.y) * 1.85);
      float oak = texture(uInteriorTexture, st).r - .5;
      vec3 pore = reliefField(st*vec2(1.85,3.82),vec3(1,0,0));
      base *= vec3(1.12, .88, .61) * (1. + .68 * oak + .21 * pore.x);
      normal = normalize(normal + vec3(.058*pore.y,0.,.17*pore.z));
      roughness = .41 - .12 * oak - .085 * pore.x;
    } else if (kind == 6 && pos.z > -4.19 && pos.z < -4.175) {
      // Slat faces and eased edges only. Preserve the matte backing and LED.
      vec2 st = vec2(pos.y * .65, (pos.x + pos.z) * 1.83);
      float walnut = texture(uInteriorTexture, st).r - .5;
      vec2 fine = texture(uInteriorTexture, st*vec2(2.65,3.2)).rb-.5;
      base *= vec3(.79, .85, .89) * (1. + .94 * walnut + .25*fine.x);
      normal = normalize(normal + vec3(.071*fine.x,.029*fine.y,0.));
      roughness = .455 - .1 * walnut;
    }
  }
`;
