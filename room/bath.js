(function () {
  'use strict';

  // Keep the original room shell, mirror plane, plants, hamper and door.
  // Remove only superseded objects, leaving the source Blender bake untouched.
  const retired = new Set([
    'Bathroom floor', 'Bathroom passage floor', 'Bathroom small black cart', 'Pink bathroom comb',
    'Bathroom light chrome bar', 'Bathroom toiletries', 'Bathroom toiletries basket',
    'Bathroom vanity detail', 'Bathroom white vanity cabinet', 'R4 | sink drain',
    'Sink basin', 'Sink rim', 'Vanity counter', 'Grey shower curtain', 'Shower curtain rod',
    'R4 | shower curtain sewn hems', 'Bathroom trim', // Old casing and curtain eyelets.
    'Raised toilet seat', 'Toilet bowl', 'Toilet bowl recess', 'Toilet cistern',
    'Toilet open seat rim', 'Toilet pedestal', 'Bathtub',
  ]);
  const finishes = { stone: 34, wood: 35, linen: 36, terry: 37, porcelain: 38, chrome: 39, diffuser: 40, eyelets: 42, water: 43 };
  // Extend the bedroom quad at the exact same elevation. Both rectangles
  // use world-space UVs, including the stagger and variation of each board.
  const flooring = [
    ['Bathroom passage floor', 4, 4.85, 3.22, 4.20],
    ['Bathroom floor', 4.85, 7.05, 2.55, 4.75],
  ];

  // Three tiny pots and all the room's other plants share two primitives.
  // Keep complete triangles in the bedroom and on the high bathroom shelf.
  function keepPlants(index, positions, model) {
    const data = index.data;
    let retained = 0;
    for (let i = 0; i < data.length; i += 3) {
      const v = 3 * data[i];
      if (positions[v] + model[12] > 6.88 && positions[v + 1] + model[13] < 1.1) continue;
      for (let j = 0; j < 3; j++) data[retained++] = data[i+j];
    }
    index.data = data.subarray(0, retained);
    index.count = retained;
  }

  const glsl = `
    uniform float uCabinet;
    // Floor light continues beyond the four-metre edge of the Cycles atlas.
    // Crossfade before the final dark texels baked at the old end wall.
    float floorShade(vec2 p, vec2 center, vec2 span) {
      float gap = length(max(abs(p-center)-span,0.));
      return 1.-.53*exp(-gap*39.)-.29*exp(-gap*6.);
    }
    vec3 bathFloorLight(vec2 p) {
      vec2 toBar = (p-vec2(3.957,3.815))*vec2(4.5,3.65);
      vec2 toVanity = (p-vec2(6.44,4.18))*vec2(1.05,1.38);
      vec3 light = vec3(.73,.596,.464) + vec3(1.88,1.16,.57)*exp(-dot(toBar,toBar))
        + vec3(.61,.49,.33)*exp(-dot(toVanity,toVanity));
      // Penumbra under the jambs, vanity toe kick, bowl, cart and hamper.
      light *= floorShade(p,vec2(4.345,3.245),vec2(.344,.061));
      light *= floorShade(p,vec2(4.756,3.05),vec2(.096,.276));
      light *= floorShade(p,vec2(4.756,4.48),vec2(.096,.31));
      light *= floorShade(p,vec2(5.217,4.13),vec2(.43,.014));
      light *= floorShade(p,vec2(6.816,4.22),vec2(.275,.415));
      // Mirror the hinge line on the floor so the opposing leaves share
      // one contact calculation. Coordinates here are x and -z in metres.
      if (p.x > 5.62) {
        vec2 q = vec2(p.x-6.507,abs(p.y-4.22)-.408);
        float arc = radians(83.)*uCabinet;
        vec2 axis = -vec2(sin(arc),cos(arc));
        float gap = length(q-axis*clamp(dot(q,axis),.0,.403));
        light *= 1.-.37*exp(-gap*16.)-.16*exp(-gap*5.5);
      }
      light *= floorShade(p,vec2(6.667,3.455),vec2(.21,.11));
      light *= floorShade(p,vec2(6.646,3.171),vec2(.269,.066));
      light *= floorShade(p,vec2(5.78,3.50),vec2(.28,.23));
      float wall = mix(4.2,4.75,smoothstep(4.7,4.86,p.x));
      return light * (1.-.54*exp(-22.*max(0.,wall-p.y)));
    }

    vec3 bathCeiling(vec2 p) {
      vec2 d = p-vec2(6.88,4.12);
      float edge = min(min(p.x-4.85,7.05-p.x),min(p.y-2.55,4.75-p.y));
      vec3 light = vec3(.52,.464,.38)+vec3(.94,.73,.51)*exp(-dot(d,d)*1.17);
      light *= 1.-.34*exp(-max(edge,0.)*11.);
      light *= floorShade(p,vec2(5.95,3.68),vec2(.164,.128));
      return light*floorShade(p,vec2(5.35,3.64),vec2(.126,.094));
    }

    void bathFinish(int kind, vec3 p, inout vec3 pigment, inout vec3 n, inout float rough, inout vec3 glow) {
      vec2 st = abs(n.y)>.7 ? p.xz : abs(n.x)>.7 ? p.zy : p.xy;
      if (kind == 34) {
        vec3 fleck = reliefField(st*2.8,vec3(0,0,1));
        float cloud = texture(uInteriorTexture,st*.66).b-.5;
        pigment *= 1.+.23*fleck.x+.15*cloud;
        rough += .12*fleck.x;
        n = normalize(n+vec3(fleck.y,0.,fleck.z)*.042);
      } else if (kind == 35) {
        pigment *= (.65+.7*texture(uInteriorTexture,st*vec2(1.,3.)).r)*grain(st.yx);
      } else if (kind == 36 || kind == 37 || kind == 41) {
        // Texture follows the length of the falls, including the gathered
        // upper band. Fade fine yarn at distance to avoid a crawling pattern.
        bool linen = kind == 36;
        vec3 nap = reliefField(st*(linen ? 2.3 : 1.64),vec3(0,1,0));
        float weave = sin(st.x*2050.) * sin(st.y*1630.);
        float filterWidth = length(fwidth(st));
        float weight = 1.-smoothstep(.00055,.0019,filterWidth);
        pigment *= 1.+(linen ? .4 : .82)*nap.x+.087*weight*weave;
        n = normalize(n+(abs(n.x)>.7 ? vec3(0.,nap.z,nap.y) : vec3(nap.y,nap.z,0.))*(linen ? .19 : .38));
        if (kind == 41) {
          pigment = vec3(.026,.024,.024)*(.89+nap.x);
          rough = .84;
        }
      } else if (kind == 38 && p.z > -2.59 && p.y > .503) {
        // Subtle variation in the glaze breaks up the long highlights.
        vec3 waviness = texture(uInteriorTexture,p.xy*.85).rgb-.5;
        rough += .054*waviness.b;
        pigment *= 1.+.088*waviness.r;
        n = normalize(n+vec3(waviness.gb,.0)*.027);
        // An arm, shelf and three bottles cast soft shadows onto the tiles.
        vec2 head = (p.xy - vec2(5.517,1.934))*vec2(6.3,8.8);
        vec2 shelf = max(abs(p.xy-vec2(6.146,1.251))-vec2(.144,.032),.0);
        pigment *= 1.-.17*exp(-dot(head,head))-.28*exp(-length(shelf)*18.);
      } else if (kind == 40) {
        glow *= vec3(4.2,3.9,3.6);
      }
    }

    // A local reflection for enamel and brushed nickel. Project the vanity
    // lamps onto the east wall and the door opening onto the opposite wall.
    vec3 bathReflection(vec3 p, vec3 ray, float rough) {
      vec3 sky = mix(vec3(.053,.042,.034),vec3(.68,.63,.54),smoothstep(-.42,.86,ray.y));
      float spread = rough*rough;
      if (ray.x > .001) {
        vec2 hit = p.zy + ray.zy * (6.90-p.x)/ray.x;
        vec2 d = hit-vec2(-4.12,2.);
        d.x -= clamp(floor(d.x/.21)+.5,-1.5,1.5)*.21;
        sky += vec3(4.,3.36,2.47)*exp(-dot(d,d)/(.003+spread*.18))*uRoomLight.z;
      } else if (ray.x < -.001) {
        vec2 hit = p.zy + ray.zy * (4.85-p.x)/ray.x;
        vec2 edge = abs(hit-vec2(-3.75,1.08))-vec2(.42,1.07);
        sky *= .54+.46*smoothstep(-.08, .07,max(edge.x,edge.y));
        sky += vec3(.98,1.,1.04)*exp(-abs(hit.x+3.73)*7.)*uRoomLight.x;
      }
      return sky;
    }
  `;
  window.RoomBath = { retired, finishes, flooring, keepPlants, glsl };
}());
