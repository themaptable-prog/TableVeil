// TableVeil • Shared terrain, water and particle renderer for TableVeil and Studio.
// Grid centres are integral. The NW-SE diagonal used for picking is also the render diagonal.
import * as T from './vendor/three.js'
import { cutPadding, cutRadius, behindBuilding } from './cutaway.js'
import { materialIndex, effectTypes } from './biomes.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const num = (n, fallback = 0) => (Number.isFinite(n) ? n : fallback)
const hash = (x, z, s = 0) => {
  let n = Math.imul(x | 0, 972663749) ^ Math.imul(z | 0, 1442695041) ^ Math.imul(s | 0, 686847427)
  n = Math.imul(n ^ (n >>> 16), 2246822507)
  n = Math.imul(n ^ (n >>> 13), 3266489909)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
const key = (x, z) => x + ',' + z
const corners = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ],
  sides = ['n', 'e', 's', 'w']
const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
]
const top = (cell, i) => cell.y + num(cell.corners?.[i])
const bottom = (c) => num(c.base, Math.min(-1, c.y - 0.1))
const plane = (c) => num(c.level, c.y + 0.2)
const lerp = (a, b, t) => a + (b - a) * t
const palette = {
  grass: '#80a15c',
  dirt: '#ad895d',
  stone: '#ac9e8a',
  sand: '#e7c88e',
  wood: '#ae7749',
  snow: '#ebf5f3',
  water: '#339997',
  acid: '#b5e340',
  lava: '#ed5a21',
}
const asColor = (raw, fallback) =>
  new T.Color(
    typeof raw === 'string' && /^#([\da-f]{3}|[\da-f]{6})$/i.test(raw)
      ? raw
      : typeof raw === 'number'
        ? raw
        : fallback,
  )
const WATER = 10,
  LAVA = 11,
  ACID = 12
function family(d, id) {
  const s = String(d.shape || d.family || id || d.name || '').toLowerCase()
  if (materialIndex.has(s)) return materialIndex.get(s)
  if (/lava|magma|molten/.test(s)) return LAVA
  if (/acid|toxic liquid/.test(s)) return ACID
  if (/water|lagoon|river|ocean|lake|stream|pool/.test(s)) return WATER
  if (/pav|slab|brick|tile|cobble|flagstone|masonry/.test(s)) return 4
  if (/plank|wood|timber|deck|floorboard/.test(s)) return 5
  if (/grass|meadow|moss|fern|pasture|lawn|peat|sod|heath|turf|prairie|field/.test(s)) return 1
  if (/soil|sand|mud|dirt|path|earth|gravel|clay|beach|silt|loam/.test(s)) return 2
  if (/stone|rock|granite|ore|basalt|cliff|cave|shale|slate/.test(s)) return 3
  if (/snow|ice|frost/.test(s)) return 6
  if (/rune/.test(s)) return 8
  if (/metal/.test(s)) return 9
  if (/marble/.test(s)) return 13
  if (/straw/.test(s)) return 14
  if (/coral/.test(s)) return 15
  return 7
}

export function heightAt(cell, x = cell.x, z = cell.z) {
  if (!cell.corners) return cell.y
  const u = clamp(x - cell.x + 0.5, 0, 1),
    v = clamp(z - cell.z + 0.5, 0, 1)
  return (
    (1 - Math.max(u, v)) * top(cell, 0) +
    Math.min(u, v) * top(cell, 2) +
    (u > v ? (u - v) * top(cell, 1) : (v - u) * top(cell, 3))
  )
}
export function terrainHit(hit) {
  const data = hit?.object?.userData,
    ref = data?.terrainFaces?.[hit.faceIndex]
  if (!ref || ref.cell?.cutCap || data.occluded?.has(ref.cell)) return null
  const { cell, face, liquid } = ref
  return {
    x: cell.x,
    z: cell.z,
    face,
    cell,
    liquid,
    y:
      face === 'bottom'
        ? bottom(cell)
        : face !== 'top'
          ? hit.point.y
          : liquid
            ? plane(cell)
            : heightAt(cell, hit.point.x, hit.point.z),
  }
}

class Batch {
  p = []
  col = []
  meta = []
  info = []
  tint = []
  accent = new T.Color('#ffffff')
  faces = []
  tri(a, b, c, A, B, C, ref, meta, info) {
    this.p.push(...a, ...b, ...c)
    this.col.push(A.r, A.g, A.b, B.r, B.g, B.b, C.r, C.g, C.b)
    this.meta.push(...meta, ...meta, ...meta)
    this.info.push(...info, ...info, ...info)
    const { r, g, b: blue } = this.accent
    this.tint.push(r, g, blue, r, g, blue, r, g, blue)
    this.faces.push(ref)
  }
  mesh(mat, occluded) {
    const g = new T.BufferGeometry()
    for (const [name, buf, size] of [
      ['position', this.p, 3],
      ['color', this.col, 3],
      ['tvCell', this.meta, 3],
      ['tvStyle', this.info, 4],
      ['tvAccent', this.tint, 3],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(buf, size))
    g.computeVertexNormals()
    g.computeBoundingBox()
    g.computeBoundingSphere()
    // Each triangle retains its stable faceIndex during cutaways. Collapse
    // hidden triangles to a single vertex so neither GPU nor raycaster sees
    // a surface there. Only indices of affected chunks change during orbit.
    const n = g.attributes.position.count
    const indices = n <= 65535 ? new Uint16Array(n) : new Uint32Array(n)
    for (let j = 0; j < n; j++) indices[j] = j
    g.setIndex(new T.BufferAttribute(indices, 1).setUsage(T.DynamicDrawUsage))
    const mesh = new T.Mesh(g, mat)
    mesh.userData = { terrain: true, terrainFaces: this.faces, occluded }
    mesh.receiveShadow = true
    // Reject hidden roof hits at the source, including in raw ray tests.
    const ray = mesh.raycast
    mesh.raycast = function (r, out) {
      const hits = []
      ray.call(this, r, hits)
      for (const h of hits) if (terrainHit(h)) out.push(h)
    }
    return mesh
  }
}

// Inject colour and coverage only. The host scene's lights, fog, shadows and colour management still apply.
function terrainMaterial(uniforms, liquid, ultra = false) {
  const mat = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: liquid,
    depthWrite: !liquid || uniforms.tvWaterView.value === 0,
  })
  // Water is one thin sheet. Drawing separate front and back passes can double the
  // cost of every frame on mobile without adding any useful transparency ordering.
  mat.forceSinglePass = true
  if (ultra) {
    // Keep the same triangle and picking data. Skip procedural surface noise,
    // waves and refraction in the per-pixel shader on low power devices.
    mat.customProgramCacheKey = () => (liquid ? 'tv-flat-liquid' : 'tv-flat-ground')
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms)
      const common = 'varying vec3 tvOffset; uniform float tvGrid, tvWaterView, tvClarity;\n'
      s.vertexShader =
        common +
        'attribute vec3 tvCell; attribute vec4 tvStyle;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          tvOffset=vec3(position.xz-tvCell.xz,tvStyle.x>0.?1.:tvStyle.x==0.?-1.:0.);
          if(tvStyle.z>.5 && tvStyle.y>position.y && tvWaterView<.5) tvOffset.z=0.;`,
        )
      s.fragmentShader =
        common +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 px=max(fwidth(tvOffset.xy),vec2(.0001));
        vec2 e=(vec2(.5)-abs(tvOffset.xy))/px;
        float edge=(1.-smoothstep(.05,1.15,min(e.x,e.y)))*(1.-smoothstep(.09,.28,max(px.x,px.y)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.99,.93,.71),tvGrid*.66*edge*max(0.,tvOffset.z));
        if(tvOffset.z<-.5){
          float hatched=(1.-smoothstep(.1,.24,abs(fract(dot(tvOffset.xy,vec2(5.,3.)))-.5)));
          diffuseColor.rgb*=.58-.14*hatched*(1.-smoothstep(.03,.08,max(px.x,px.y)));
        }
        ${liquid ? 'diffuseColor.a=tvWaterView>.5?.17:mix(.9,.52,tvClarity);' : ''}`,
        )
    }
    return mat
  }
  mat.customProgramCacheKey = () => (liquid ? 'tv-liquid-5' : 'tv-ground-5')
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    const shared = `
      varying vec3 tvPos;
      varying vec3 tvPivot;
      varying vec4 tvKind;
      varying vec3 tvInk;
      uniform float tvClock;
      uniform float tvGrid;
      uniform float tvWaterView;
      uniform float tvClarity;
      uniform float tvRain;
      uniform float tvGust;
    `
    s.vertexShader =
      'attribute vec3 tvCell;attribute vec3 tvAccent;attribute vec4 tvStyle;' +
      shared +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      tvPos=position;tvPivot=tvCell;tvKind=tvStyle;tvInk=tvAccent;
      if(tvStyle.x==-48.&&tvStyle.z>.5&&tvGust>0.){
        float arm=max(0.,position.y-tvStyle.y);
        float bend=sin(3.1*tvClock+dot(tvCell.xz,vec2(.79,1.73)));
        transformed.xz+=vec2(.31,.13)*arm*(.44+bend)*tvGust;
      }
    `,
      )
    s.fragmentShader =
      shared +
      `
      float tvHash(vec2 p){
        vec3 k=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        k+=dot(k,k.yzx+33.33);
        return fract((k.x+k.y)*k.z);
      }
      float tvNoise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(tvHash(i),tvHash(i+vec2(1.,0.)),f.x),
          mix(tvHash(i+vec2(0.,1.)),tvHash(i+vec2(1.)),f.x),f.y);
      }
    ` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 uvG=tvPos.xz;
      vec2 delta=uvG-tvPivot.xz;
      float style=floor(abs(tvKind.x)+.5);
      vec2 pix=max(fwidth(uvG),vec2(.0001));
      vec2 edge=(vec2(.5)-abs(delta))/pix;
      float cellLine=(1.-smoothstep(.05,1.1,min(edge.x,edge.y)))*(1.-smoothstep(.085,.26,max(pix.x,pix.y)));
      float detail=1.-smoothstep(.025,.14,max(pix.x,pix.y));
      ${
        liquid
          ? `
      // A world-space stream pattern follows the painted current. Calm cells pulse in place.
      vec2 stream=tvKind.yz; float rate=length(stream);
      vec2 along=rate<.0001?normalize(vec2(.72,1.)):stream/rate;
      vec2 ripple=vec2(dot(uvG,vec2(-along.y,along.x)),dot(uvG,along)-tvClock*rate*.42);
      bool lip=tvKind.x<0.;
      if(lip)ripple=vec2(tvPos.x+tvPos.z,-tvPos.y-tvClock*.85*rate);
      float swell=tvNoise(ripple*vec2(3.,1.3)+.11*tvClock);
      float swell2=tvNoise(ripple*vec2(9.,3.)-.17*tvClock);
      float ridge=sin(ripple.y*22.+swell*7.+ripple.x*3.+tvClock*1.7);
      float wave=smoothstep(.69,.92,swell2+.14*swell+.07*ridge);
      float stripe=sin(ripple.y*48.-ripple.x*5.+2.*swell+2.7*tvClock);
      float light=smoothstep(.86,.98,swell2+.115*stripe+.042*swell)*detail;
      float ring=0.;
      if(tvRain>0.&&!lip){
        vec2 drops=uvG*2.4;
        float phase=fract(tvClock*1.65+tvHash(floor(drops))*5.);
        float dist=length(fract(drops)-.5);
        ring=tvRain*phase*(1.-phase)*(1.-smoothstep(.015,.071,abs(dist-.48*phase)));
      }
      vec4 banks=mod(floor(abs(tvKind.w)/vec4(1.,2.,4.,8.)),2.);
      vec4 gap=vec4(.5+delta.y,.5-delta.x,.5-delta.y,.5+delta.x);
      vec4 foam=banks*(1.-smoothstep(vec4(0.),vec4(.08+.1*swell2),gap));
      float surf=clamp(max(max(foam.x,foam.y),max(foam.z,foam.w))*(.65+.3*swell),0.,1.);
      if(tvKind.x<0.)surf=0.;
      if(style>10.5 && style<11.5){
        float cracks=smoothstep(.21,.3,abs(swell*.66+swell2*.34-.53));
        float crust=smoothstep(.61,.78,swell*.7+swell2*.3);
        diffuseColor.rgb=mix(diffuseColor.rgb*(.47+swell*.82),vec3(.083,.039,.026),crust);
        totalEmissiveRadiance=((tvInk*.4+vec3(.53,.058,.002))*(.22+.58*swell)+vec3(1.,.62,.065)*cracks)*(1.-crust);
      }else{
        float fresnel=clamp(1.-abs(normalize(cameraPosition-tvPos).y),0.,1.);
        vec3 glint=style>11.5?mix(tvInk,vec3(.85,1.,.24),.3):vec3(.74,.98,1.);
        vec3 bed=diffuseColor.rgb*(.73+swell*.45+.17*swell2);
        float shine=dot(normalize(cameraPosition-tvPos),vec3(.25,.7,.65));
        float glare=smoothstep(.66,.98,shine+.12*ridge);
        float foamBand=surf*smoothstep(.12,.93,swell2+.3*ridge);
        float highlight=clamp(.055*wave+(.11+.29*glare)*light+.32*surf+.35*foamBand+ring,0.,.95);
        if(lip)highlight=.085+.17*wave+.15*ridge;
        diffuseColor.rgb=mix(mix(bed,glint,.25*fresnel*fresnel),glint,max(0.,highlight));
        totalEmissiveRadiance+=diffuseColor.rgb*(style>11.5?.38:.048)+glint*(.07+glare*.33)*light;
      }
      diffuseColor.a=tvKind.w<0.?1.:clamp(fract(tvKind.w)*2.+surf*.14,0.,1.);
      if(tvWaterView>.5){
        // Inspect the bed through the ripples without painting the grid twice.
        diffuseColor.a*=mix(.63,.16,tvClarity);
        cellLine=0.;
      }else if(style==10.){
        // Keep authored opacity at the neutral preference. Clarity only
        // changes the local display, never the scene's visibility rules.
        float amount=tvClarity-.65;
        diffuseColor.a=amount<0.?mix(diffuseColor.a,1.,-1.32*amount):diffuseColor.a*(1.-1.83*amount);
      }
      `
          : `
      bool sidewall=tvKind.x<0.;
      vec2 stoneUV=sidewall?vec2(uvG.x+uvG.y,tvPos.y):uvG;
      float fleck=tvHash(floor(stoneUV*vec2(25.,28.)));
      float broad=tvNoise(stoneUV*3.3);
      float paint=(broad-.5)*.11+(fleck-.5)*detail*.075;
      float mark=0.;
      float shine=0.;
      vec2 v=stoneUV;
      float aa=clamp(max(pix.x,pix.y),.003,.05);
      float coarse=tvHash(floor(v*3.));
      if(sidewall&&style!=48.){
        float cliff=tvPivot.y-tvPos.y;
        float strata=tvNoise(vec2(v.x*1.2,v.y*7.+broad));
        if(style==1.||(style>=16.&&style<=23.)){
          float mud=smoothstep(.08,.16,cliff-.08*broad);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.245,.126,.057),mud);
        }
        paint+=.16*(strata-.5)+.055*cos(floor(v.y*11.+strata*2.));
      }
      if(style>=16.&&style<=23.){
        // Tufted turf and fine debris. All grain is locked to the world.
        float moss=tvNoise(v*8.+broad);
        float tufts=tvHash(floor(v*vec2(49.,23.)+broad));
        paint+=.23*(moss-.5)+detail*(tufts-.5)*.145;
        if(style==20.||style==21.||style==22.){
          vec2 q=v*7.;
          vec2 off=fract(q)-.5;
          float a=tvHash(floor(q))*6.283;
          off=mat2(cos(a),sin(a),-sin(a),cos(a))*off;
          off.x*=style==21.?5.:1.7;
          mark=.48*(1.-smoothstep(.21,.32,length(off)))*step(.45,moss);
        }
      }else if(style==24.){
        float crest=sin(v.y*26.+broad*2.+sin(v.x*5.+v.y*4.)*.74);
        paint+=crest*.09;
        mark=.28*smoothstep(.54,1.,crest);
      }else if(style==25.||style==26.||style==27.||style==31.){
        vec2 q=v*vec2(style==31.?3.1:2.9,3.8)+(broad-.5)*.24;
        vec2 co=fract(q)-.5;
        float grout=max(abs(co.x),abs(co.y));
        if(style==31.||style==27.)grout=mix(grout,length(co),.31);
        if(style==26.)grout=max(grout,abs(co.x+co.y)*.59);
        float edge=smoothstep(.42,.47+aa*2.,grout);
        if(style==26.||style==25.)mark=edge*.8;
        else{
          paint+=((tvHash(floor(q))-.5)*.43-.43*edge+co.y*.29)*detail;
          mark=.17*(1.-edge)*smoothstep(.25,.46,co.y);
        }
      }else if(style==28.||style==29.||style==30.){
        float seam=abs(sin(v.y*(style==28.?16.:6.)+broad*4.+v.x*2.));
        mark=1.-smoothstep(.015,.13+aa*2.,seam);
        if(style==29.)mark*=smoothstep(.31,.81,fleck+.3*broad);
        if(style==28.)paint+=floor(seam*5.)*.048-.11;
        if(style==30.)paint+=.17*coarse;
      }else if(style==32.){
        vec2 q=v*3.;
        vec2 a=vec2(1.,1.732);
        vec2 u=mod(q,a)-.5*a,w=mod(q+.5*a,a)-.5*a;
        vec2 h=dot(u,u)<dot(w,w)?u:w;
        float rim=max(abs(h.x),dot(abs(h),vec2(.5,.866)));
        paint+=h.y*.18;
        mark=smoothstep(.42,.45+aa,rim);
        paint-=.35*smoothstep(.47,.49+aa,rim);
      }else if(style==33.){
        vec2 q=v*2.;
        mark=mod(floor(q.x)+floor(q.y),2.);
        paint-=.4*smoothstep(.459,.50,max(abs(fract(q.x)-.5),abs(fract(q.y)-.5)))*detail;
      }else if(style==34.||style==35.){
        vec2 p=v*(style==34.?1.5:4.);
        if(mod(floor(p.x)+floor(p.y),2.)<1.)p=p.yx;
        float board=abs(fract(p.y*4.)-.5);
        float gap=max(board,abs(fract(p.x)-.5));
        float shade=tvHash(floor(p*vec2(1.,4.)));
        paint+=.33*(shade-.5)+.06*sin(p.y*126.+broad*5.);
        paint-=.35*smoothstep(.43,.51,gap)*detail;
        mark=smoothstep(.3,.44,board)*.32;
      }else if(style==36.||style==37.||style==38.||style==39.){
        vec2 p=abs(fract(v+.5)-.5);
        float square=max(p.x,p.y), diamond=p.x+p.y;
        float frame=abs(square-.44);
        if(style==36.){
          mark=1.-smoothstep(.014,.028+aa,min(abs(diamond-.27),abs(square-.21)));
          mark+=.7*smoothstep(.18,.22,p.x)*smoothstep(.18,.22,p.y);
          paint+=.2*(tvHash(floor(v*12.))-.5)*detail;
        }else if(style==37.){
          paint-=.125*smoothstep(.85,.96,sin(v.y*14.+v.x*3.+broad*5.));
          mark=1.-smoothstep(.006,.013+aa,min(frame,abs(frame-.038)));
        }else if(style==38.){
          mark=1.-smoothstep(.003,.023+aa,min(frame,abs(diamond-.23)));
          paint+=.12*sin(v.y*142.)*detail;
        }else{
          float star=tvHash(floor(v*11.));
          vec2 pt=abs(fract(v*11.)-.5);
          shine=step(.87,star)*(1.-smoothstep(.015,.09+aa,min(pt.x,pt.y)))*(1.-smoothstep(.01,.43,length(pt)));
          mark=.39*broad+.63*shine;
        }
      }else if(style==40.||style==41.){
        vec2 p=abs(fract(v+.5)-.5);
        float a=style==40.?min(abs(p.x-.24),abs(p.y-.24)):abs(length(p)-.39);
        float b=style==40.?abs(max(p.x,p.y)-.17):abs(p.x+p.y-.27);
        mark=1.-smoothstep(.007,.015+aa,min(a,b));
        shine=mark*.7;
      }else if(style==42.){
        vec2 p=v*vec2(6.,8.);
        p.x+=.5*floor(p.y);
        float scallop=length(vec2(fract(p.x)-.5,fract(p.y)*.6));
        mark=smoothstep(.49,.61,scallop);
        paint+=.36*(scallop-.28);
      }else if(style==43.){
        vec2 p=fract(v*2.)-.5;
        float ang=atan(p.y,p.x);
        float fossil=abs(fract(length(p)*8.-ang*.1591549)-.5);
        mark=(1.-smoothstep(.06,.21,fossil))*(1.-smoothstep(.21,.46,length(p)));
      }else if(style==44.||style==45.){
        vec2 p=abs(fract(v+.5)-.5);
        if(style==44.)mark=smoothstep(.53,.79,broad+.16*fleck);
        else mark=1.-smoothstep(.24,.45,max(abs(fract(v.x*5.)-.5),abs(fract(v.y*5.)-.5)));
        paint-=.42*smoothstep(.48,.5,max(p.x,p.y))*detail;
      }else if(style==46.||style==47.){
        vec2 p=fract(v*6.)-.5;
        float reef=abs(length(p)-.21);
        mark=(1.-smoothstep(.01,.069+aa,reef))*smoothstep(.34,.65,broad);
        if(style==47.)mark*=step(.1,p.y);
      }else if(style==4. || style==5.){
        vec2 brick=stoneUV*(style==4.?vec2(2.,3.):vec2(.4,4.));
        brick.x+=floor(brick.y)*.5;
        vec2 rim=abs(fract(brick)-.5);
        float grout=smoothstep(.444,.494,max(rim.x,rim.y));
        paint+=((tvHash(floor(brick))-.5)*.2-grout*.3)*detail;
        if(style==5.)paint+=.05*detail*sin(stoneUV.y*115.+broad*8.);
      }else if(style==8.){
        vec2 mark=abs(fract(stoneUV+.5)-.5);
        float glyph=min(abs(mark.x+mark.y-.33),abs(length(mark)-.33));
        totalEmissiveRadiance=vec3(.34,.11,.55)*(1.-smoothstep(.003,.018,glyph))*detail;
      }else if(style==9.){
        vec2 edge=abs(fract(stoneUV+.5)-.5);
        float stud=1.-smoothstep(.018,.032,length(edge-.42));
        paint+=detail*(.12*sin(dot(stoneUV,vec2(2.,4.)))+.36*stud-.32*smoothstep(.47,.50,max(edge.x,edge.y)));
      }else if(style==13.){
        float vein=abs(sin(dot(stoneUV,vec2(7.,5.))+3.1*broad));
        paint-=.19*detail*(1.-smoothstep(.0,.27,vein));
      }else if(style==14.){
        vec2 fibre=vec2(4.*stoneUV.x+stoneUV.y,31.*stoneUV.y+2.*stoneUV.x);
        paint+=detail*(tvHash(floor(fibre))-.5)*.44;
      }else if(style==15.){
        paint+=.18*detail*cos(15.*tvNoise(stoneUV*5.));
      }else if(sidewall&&style!=48.){
        if(style==3.)paint+=.065*(tvHash(floor(stoneUV*vec2(3.,4.)+broad*.12))-.5);
      }else if(style==1.||style==2.){
        paint+=.067*(floor(tvNoise(stoneUV*9.)*3.)-1.);
      }
      float ink=clamp(mark*detail,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,tvInk,ink);
      diffuseColor.rgb*=max(.22,1.+paint*(.57+.77*tvKind.w));
      totalEmissiveRadiance+=tvInk*shine*detail;
      if(tvKind.z>.5 && tvKind.y>tvPos.y){
        if(tvWaterView<.5)cellLine=0.;
        else{
          // Refracted light is in continuous world coordinates, even over
          // sloping bottoms and neighbouring chunks at different depths.
          float depth=tvKind.y-tvPos.y;
          float haze=1.-exp(-depth*mix(.26,.065,tvClarity));
          vec2 bedUV=uvG+depth*vec2(.14,.2);
          float t=tvClock*.28;
          float warp=tvNoise(bedUV*.95+vec2(t,-.6*t));
          float caustic=abs(tvNoise(bedUV*1.85+warp+vec2(-.4*t,t))-.49);
          float ribbon=(1.-smoothstep(.0,.083,caustic))*detail*(1.-haze*.65);
          vec3 waterTint=mix(vec3(.27,.84,.88),vec3(.07,.43,.64),haze);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*waterTint,.37+.52*haze);
          if(tvWaterView>1.5){
            float lum=dot(diffuseColor.rgb,vec3(.26,.58,.16));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.008,.075,.122)+lum*vec3(.12,.76,1.14),.45+.26*haze);
          }
          diffuseColor.rgb+=vec3(.052,.125,.105)*ribbon;
          totalEmissiveRadiance+=vec3(.004,.025,.028)*(.6+haze);
        }
      }
      `
      }
      if(tvKind.x==0.){
        // A clipped solid is never a walkable floor. Mark it with a
        // continuous diagonal grain, no grid and only an exterior trim.
        float phase=dot(tvPos.xz,vec2(4.7,3.3));
        float stroke=1.-smoothstep(.07,.18,abs(fract(phase)-.5));
        vec4 rim=mod(floor(tvKind.y/vec4(1.,2.,4.,8.)),2.);
        vec4 dist=vec4(.5+delta.y,.5-delta.x,.5-delta.y,.5+delta.x);
        float trim=dot(rim,vec4(1.)-smoothstep(vec4(.02),vec4(.05),dist));
        diffuseColor.rgb*=.55-.13*stroke*detail-.19*min(1.,trim);
      }
      if(tvKind.x>0.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.99,.93,.71),tvGrid*.6*cellLine);
    `,
      )
  }
  return mat
}

// Clip each side against all neighbouring occupied intervals. Include the crossing of
// two ramps, so opposite slopes meet in a triangle instead of leaving a gap.
function visibleBands(a, b, floor, adj, i, render) {
  const L = (p, t) => lerp(p[0], p[1], t)
  const own = [a[1], b[1]],
    low = [floor, floor],
    lines = [own, low],
    intervals = []
  for (const n of adj) {
    const nBottom = [n.base, n.base],
      nTop = [n.heights[(i + 3) % 4], n.heights[(i + 2) % 4]]
    if (nBottom[0] >= Math.max(...own) || Math.max(...nTop) <= floor) continue
    intervals.push([nBottom, nTop])
    lines.push(nBottom, nTop)
  }
  const cuts = [0, 1]
  for (let j = 0; j < lines.length; j++)
    for (let k = j + 1; k < lines.length; k++) {
      const u = lines[j][0] - lines[k][0],
        v = lines[j][1] - lines[k][1]
      if (u * v < 0) cuts.push(u / (u - v))
    }
  cuts.sort((a, b) => a - b)
  for (let j = 1; j < cuts.length; j++) {
    const left = cuts[j - 1],
      right = cuts[j],
      m = (left + right) / 2
    if (right - left < 1e-5) continue
    let lower = low
    function draw(limit) {
      const upper = L(limit, m) < L(own, m) ? limit : own
      if (L(lower, m) >= L(upper, m) - 1e-5) return
      const loc = (u, line) => [lerp(a[0], b[0], u), L(line, u), lerp(a[2], b[2], u)]
      render(loc(left, upper), loc(right, upper), loc(right, lower), loc(left, lower))
    }
    for (const [bot, cap] of intervals) {
      draw(bot)
      if (L(cap, m) > L(lower, m)) lower = cap
    }
    draw(own)
  }
}
function projectWater(vertices, h) {
  // Plane / ramp intersection with the exact same diagonal as the solid face.
  const out = []
  for (let i = 0; i < 3; i++) {
    const [x, y, z] = vertices[i],
      [X, Y, Z] = vertices[(i + 1) % 3]
    if (y < h) out.push([x, h, z])
    if (y < h !== Y < h) {
      const u = (h - y) / (Y - y)
      out.push([lerp(x, X, u), h, lerp(z, Z, u)])
    }
  }
  return out
}

// Low clusters and scattered chips are visual relief. Each decorative triangle carries
// a null pick reference so it can never steal the tap intended for a floor or a wall.
function dressCell(batch, cell, surf, source, meta, rich) {
  const { x, z } = cell,
    style = surf.type
  const turf = style === 1 || (style >= 16 && style <= 19) || style === 23
  const stone = style === 2 || style === 3 || style === 22 || style === 27 || style === 46 || style === 47
  const leaves = style === 20 || style === 21
  if (!turf && !stone && !leaves) return
  const seed = hash(x, z, 86)
  if (seed < (turf ? 0.23 : leaves ? 0.24 : 0.55)) return
  const count = turf ? 1 + Math.floor(seed * (rich ? 3 : 2)) : 1 + Math.floor(seed * 2)
  const tag = [-48, 0, turf ? 1 : 0, 0]
  const tri = (a, b, c, A, B = A, C = B) => batch.tri(a, b, c, A, B, C, null, meta, tag)
  const root = source.clone().multiplyScalar(0.55)
  const tip = source
    .clone()
    .lerp(surf.accent, style === 1 ? 0.48 : 0.14)
    .multiplyScalar(1.44)
  const mix = source.clone().lerp(tip, 0.41)
  const yellow = new T.Color('#f3b844')
  for (let j = 0; j < count; j++) {
    const X = x + 0.79 * (hash(x, z, 21 + j) - 0.5),
      Z = z + 0.79 * (hash(x, z, 31 + j) - 0.5)
    const Y = heightAt(cell, X, Z)
    tag[1] = Y
    const r = hash(x, z, 42 + j)
    const angle = r * (2 * Math.PI)
    const P = [X, Y - 0.005, Z]
    if (turf) {
      // Bowed leaves with a darker root and sunlit tips. Anchor them to the exact ramp.
      const height = (0.052 + 0.085 * r + 0.025 * seed) * (style === 23 ? 2.1 : style === 18 ? 1.3 : 1)
      const blades = rich ? 5 : 4
      for (let k = 0; k < blades; k++) {
        const a = angle + k * 2.39,
          s = Math.sin(a),
          c = Math.cos(a)
        const h = height * (0.65 + 0.37 * hash(x, z, 68 + k))
        const L = h * (0.41 + 0.16 * k),
          w = 0.015 + 0.008 * r
        const l = [X - c * w, Y - 0.008, Z + s * w],
          q = [X + c * w, Y - 0.008, Z - s * w]
        const joint = [X + 0.36 * L * s + w * c, Y + 0.65 * h, Z + 0.36 * L * c - w * s]
        const t = [X + s * L, Y + h, Z + c * L]
        tri(l, q, joint, root, root, mix)
        tri(l, joint, t, root, mix, tip)
      }
      const bloom =
        style === 16
          ? 0.36
          : style === 17
            ? 0.66
            : style === 18
              ? 0.49
              : style === 19
                ? 0.65
                : style === 23
                  ? 0.72
                  : 0.875
      if (r > bloom) {
        const H = Y + height * 1.19
        const petal = style === 1 ? new T.Color(r > 0.925 ? '#ffd777' : '#fff8d3') : surf.accent
        const n = style === 17 ? 3 : style === 23 ? 1 : 5
        const center = [X, H, Z]
        tri([X - 0.009, Y, Z], [X + 0.009, Y, Z], center, root, mix, tip)
        tri([X, Y, Z - 0.009], [X, Y, Z + 0.009], center, root, mix, tip)
        if (n === 1) {
          tri([X - 0.017, H - 0.037, Z], [X + 0.017, H - 0.037, Z], [X, H + 0.069, Z], petal)
          tri([X, H - 0.037, Z - 0.017], [X, H - 0.037, Z + 0.017], [X, H + 0.069, Z], petal)
        } else {
          const rad = 0.033 + 0.019 * seed
          for (let k = 0; k < n; k++) {
            const a = angle + (k * 2 * Math.PI) / n
            const l = [X + rad * Math.sin(a), H + 0.017, Z + rad * Math.cos(a)]
            const m = [X + rad * Math.sin(a + 0.79), H + 0.012, Z + rad * Math.cos(a + 0.79)]
            tri(center, m, l, yellow, petal, petal)
          }
        }
      }
    } else if (stone) {
      const size = (0.018 + 0.056 * r) * (style === 3 || style === 27 ? 1.5 : style === 46 ? 1.13 : 0.78)
      const side = source.clone().lerp(surf.accent, 0.23).multiplyScalar(0.71)
      const top = source.clone().lerp(surf.accent, 0.48).multiplyScalar(1.18)
      const A = [X + size * 0.18, Y + 0.74 * size, Z + size * 0.04]
      const edge = []
      for (let k = 0; k < 5; k++) {
        const a = angle + k * 1.25664,
          dx = size * Math.sin(a),
          dz = 0.81 * size * Math.cos(a)
        edge.push([X + dx, heightAt(cell, X + dx, Z + dz) - 0.006, Z + dz])
      }
      for (let k = 0; k < 5; k++) tri(A, edge[k], edge[(k + 1) % 5], top, side, side)
    } else {
      const s = 0.072 * Math.sin(angle),
        c = 0.072 * Math.cos(angle)
      const width = style === 21 ? 0.14 : 0.48
      const q = [X + s, Y + 0.018, Z + c]
      const l = [X + s * 0.44 - c * width, Y + 0.021, Z + c * 0.44 + s * width]
      const m = [X + s * 0.44 + c * width, Y + 0.016, Z + c * 0.44 - s * width]
      const tone = surf.accent.clone().multiplyScalar(0.66 + 0.47 * r)
      tri(P, l, q, mix, tone, tone)
      tri(P, q, m, tone, tone, mix)
    }
  }
}

// Intersect a tapering camera corridor with the occupied vertical interval
// of each block. A low camera can look below the roof; a high one can see
// through it. This only touches the view's authorised geometry. It never
// removes an obstacle from sight tests, world storage or network snapshots.
function cutaway(batches, pitch, occluded, at) {
  let current = new Set(),
    next = new Set()
  const change = (attr, start, end, hide) => {
    if (start === end) return
    if (hide) attr.array.fill(0, start, end)
    else for (let j = start; j < end; j++) attr.array[j] = j
    attr.needsUpdate = true
  }
  const update = (b, hide) => {
    change(b.g, b.g0, b.g1, hide)
    change(b.w, b.w0, b.w1, hide)
    if (hide) occluded.add(b.cell)
    else occluded.delete(b.cell)
  }
  return (pt, radius = 4, camera, shown, policy) => {
    if (!pt && !current.size) return
    next.clear()
    const section = policy?.section
    if (pt && radius > 0) {
      const { x, z } = pt
      let y = pt.y
      // Panning across an elevated plain can put the orbit target inside a
      // solid. Anchor at its true surface so the plain does not disappear.
      if (pt.cellId == null && pt.id == null && pt.itemId == null) {
        for (const b of at(Math.round(x), Math.round(z))) {
          if (!b.cell.openTop && y >= b.min && y <= b.max) y = Math.max(y, b.level ?? heightAt(b.cell, x, z))
        }
      }
      const dx = (camera?.x ?? x) - x,
        dz = (camera?.z ?? z) - z,
        dy = (camera?.y ?? y + 1) - y
      const span = dx * dx + dz * dz
      const padding = cutPadding(radius)
      const margin = pitch * 0.71 + radius + padding
      const active = pt.cellId ?? pt.id
      // A generic orbit target can hover over uneven terrain. Don't cut
      // away small steps under it unless a specific surface was chosen.
      const clearance = active != null || pt.itemId != null ? 0.015 : 1.2
      for (const sector of batches.values()) {
        const ox = sector.x - x,
          oz = sector.z - z
        const t = span > 1e-8 ? clamp((ox * dx + oz * dz) / span, 0, 1) : 0
        if (!section?.wide && (ox - t * dx) ** 2 + (oz - t * dz) ** 2 > margin * margin) continue
        for (const b of sector.blocks) {
          if ((active != null && b.cell.id === active) || shown?.has(b.cell.id)) continue
          if (section) {
            // Retain ramps and minor changes in floor elevation. A suspended
            // slab is a roof. Rock rising from the floor is a boundary.
            const base = b.cell.cutFloor ?? section.ground
            if (b.max <= base + (b.cell.cutCap ? 0.01 : policy.protect)) continue
            if (b.min <= base + 0.1 || b.cell.cutCap) {
              const gate = base + section.height
              if (b.max <= gate + 0.01 || !section.front(b.x, b.z, b.max, 0.71)) continue
              if (!b.cell.cutCap && b.cell.corners && Math.min(...b.heights) <= base + 0.61) continue
              next.add(b)
              section.draw.rock(b, gate)
              continue
            }
            if (section.roof(b.x, b.z, b.min) || (section.wide && section.front(b.x, b.z, b.max))) {
              next.add(b)
              continue
            }
          }
          if (b.cell.cutCap) continue
          if (policy && b.max <= y + policy.protect && !b.cell.openTop) continue
          const bx = b.x - x,
            bz = b.z - z
          if (
            Math.abs(bx) <= 0.5 &&
            Math.abs(bz) <= 0.5 &&
            !b.cell.openTop &&
            Math.abs(y - (b.level ?? heightAt(b.cell, x, z))) < 0.025
          )
            continue
          if (!camera) {
            if (b.max > y + clearance && bx * bx + bz * bz <= radius * radius) next.add(b)
            continue
          }
          // Horizontal rays need a separate path to avoid NaN at infinity.
          let first = 0,
            last = 1
          if (Math.abs(dy) < 1e-6) {
            if (b.max <= y + clearance || b.min > y) continue
          } else {
            if (dy > 0 && b.max <= y + clearance) continue
            if (dy < 0 && b.min >= y - clearance) continue
            const u = (b.min - y) / dy,
              v = (b.max - y) / dy
            first = Math.max(0, Math.min(u, v))
            last = Math.min(1, Math.max(u, v))
            if (first > last) continue
          }
          const along = bx * dx + bz * dz
          const t = span > 1e-8 ? clamp(along / span, first, last) : first
          // Recess a broad opening in a suspended ceiling and only clear
          // terrain at foot level where it obstructs the viewing ray.
          const suspended = b.min > y + 0.04
          // At foot level widen only towards the camera. This avoids erasing
          // nearby steps and the walls behind the selected square.
          let reach = 0.71
          if (suspended) {
            if (behindBuilding(b.cell, along, span, dy, first))
              reach += Math.min(radius, cutRadius(1)) * (1 - t)
            else reach = radius * (1 - t) + padding
          } else if (!policy?.surface && b.max > y + 0.75 && along > 0) reach += (padding - 0.71) * (1 - t)
          if ((bx - t * dx) ** 2 + (bz - t * dz) ** 2 <= reach * reach) next.add(b)
        }
      }
    }
    // A newly exposed interior cut needs a narrow reveal where the old
    // chunk had culled a hidden face. Fill only the previous shared height.
    if (section) {
      for (const b of next) {
        section.lifted.add(b.cell.id)
        const base = b.cell.cutFloor ?? section.ground
        const top = b.min <= base + 0.1 || b.cell.cutCap ? base + section.height : b.base
        for (let i = 0; i < 4; i++) {
          const [dx, dz] = directions[i]
          for (const n of at(b.x + dx, b.z + dz)) {
            if (next.has(n)) continue
            const lo = Math.max(n.base, top, b.base)
            const hi = Math.min(
              n.heights[(i + 2) % 4],
              n.heights[(i + 3) % 4],
              b.heights[i],
              b.heights[(i + 1) % 4],
            )
            if (hi > lo + 0.001) section.draw.seam(n, i, lo, hi)
          }
        }
      }
    }
    for (const b of current) if (!next.has(b)) update(b, false)
    for (const b of next) if (!current.has(b)) update(b, true)
    const swap = current
    current = next
    next = swap
  }
}
export function buildTerrain(world, getDef = () => null, options = {}) {
  const group = new T.Group(),
    stacks = new Map(),
    defs = new Map()
  const ultra = options.quality === 'ultra',
    short = ultra || options.quality === 'low',
    large = world.cells.length > 3800
  const uniforms = {
    tvWaterView: { value: options.waterView === 'under' ? 2 : options.waterView === 'through' ? 1 : 0 },
    tvClarity: { value: clamp(num(options.waterClarity, 0.65), 0.1, 1) },
    tvGrid: { value: clamp(num(options.grid, 0.24), 0, 1) },
    tvClock: { value: 0 },
    tvRain: {
      value:
        short || options.reducedMotion
          ? 0
          : world.weather === 'storm'
            ? 1
            : world.weather === 'rain'
              ? 0.74
              : 0,
    },
    tvGust: {
      value: options.reducedMotion
        ? 0
        : ['storm', 'wind', 'blizzard', 'sandstorm'].includes(world.weather)
          ? 1
          : world.weather === 'rain'
            ? 0.36
            : 0,
    },
  }
  const timeSteps = []
  const occluded = new Set()
  const batches = new Map()
  const bubbles = []
  // At most 20×20 columns per VBO on large maps. Keep a compact room in one
  // draw call. Splitting large maps lets Three reject off-camera chunks and
  // lets the raycaster use its bounds test before doing any triangle work.
  const pitch = 20,
    chunked = world.cells.length > 900
  let low = -1,
    high = 1
  for (const c of world.cells) {
    low = Math.min(low, bottom(c))
    high = Math.max(high, num(c.y, 0), num(c.base, 0), num(c.level, -Infinity))
  }
  const floorProxy = low - 8,
    ceilingProxy = high + 8
  group.name = 'Terrain'
  const definition = (id) => {
    if (defs.has(id)) return defs.get(id)
    const d = getDef(id) || {},
      type = family(d, id),
      color = asColor(d.color, palette[id] || '#908570')
    const obj = {
      id,
      d,
      type,
      color,
      accent: asColor(d.accent, color),
      rough: clamp(num(d.roughness, 0.55), 0, 1),
      liquid: d.liquid ?? (type >= WATER && type <= ACID),
    }
    defs.set(id, obj)
    return obj
  }
  let minX = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity,
    maxY = -Infinity
  for (const cell of world.cells) {
    const { x, y, z } = cell
    if (![x, y, z].every(Number.isFinite)) continue
    const base = cell.openBottom ? floorProxy : bottom(cell),
      heights = cell.openTop
        ? [ceilingProxy, ceilingProxy, ceilingProxy, ceilingProxy]
        : corners.map((_, i) => top(cell, i)),
      surf = definition(cell.faces?.top || cell.mat || 'grass')
    const liquid =
      !cell.openTop && cell.liquid ? definition(cell.liquid === true ? 'water' : cell.liquid) : null
    const level = liquid ? plane(cell) : null
    // A column of liquid isn't a solid obstruction. A swimmer's viewing
    // ray should never excavate a hole in the bed beneath its own feet.
    const max = cell.openTop ? Infinity : Math.max(...heights)
    const min = cell.openBottom ? -Infinity : base
    const data = { cell, x, y, z, base, heights, surf, liquid, level, max, min }
    const cx = Math.floor(x / pitch),
      cz = Math.floor(z / pitch)
    const sector = chunked ? key(cx, cz) : 'all'
    if (!batches.has(sector))
      batches.set(sector, { x: (cx + 0.5) * pitch, z: (cz + 0.5) * pitch, blocks: [] })
    batches.get(sector).blocks.push(data)
    const k = key(x, z)
    if (!stacks.has(k)) stacks.set(k, [])
    stacks.get(k).push(data)
    minX = Math.min(x, minX)
    maxX = Math.max(x, maxX)
    minZ = Math.min(z, minZ)
    maxZ = Math.max(z, maxZ)
    maxY = Math.max(maxY, y)
  }
  for (const stack of stacks.values()) if (stack.length > 1) stack.sort((a, b) => a.base - b.base)
  const at = (x, z) => stacks.get(key(x, z)) || []
  let solidMaterial,
    waterMaterial,
    animated = false
  for (const batch of batches.values()) {
    const ground = new Batch(),
      water = new Batch()
    for (const data of batch.blocks) {
      data.g0 = ground.faces.length * 3
      data.w0 = water.faces.length * 3
      const { cell, x, y, z, base, heights, surf, liquid, level } = data
      const salt = hash(x, z),
        meta = [x, y, z]
      const points = corners.map(([dx, dz], i) => [x + dx, heights[i], z + dz])
      const near = directions.map(([dx, dz]) => at(x + dx, z + dz))
      const ref = { cell, face: 'top', liquid: false }
      const source = surf.color.clone().multiplyScalar(0.935 + salt * 0.13)
      // Open ends have no fictitious selectable caps. The finite proxy values
      // only clip vertical faces, never surfaces or the logical interval.
      if (!cell.openTop) {
        const natural = (t) => t <= 3 || t === 6 || (t >= 16 && t <= 30) || t >= 46
        ground.accent = surf.accent
        const edgeStyles =
          short || large || cell.cutCap
            ? null
            : near.map((stack, i) => {
                let closest,
                  dist = 1e7,
                  waterline
                const mid = (heights[i] + heights[(i + 1) % 4]) * 0.5
                for (const other of stack) {
                  const edge = (other.heights[(i + 2) % 4] + other.heights[(i + 3) % 4]) * 0.5,
                    delta = Math.abs(mid - edge)
                  if (delta < dist) {
                    closest = other
                    dist = delta
                  }
                  if (other.liquid && Math.abs(other.level - mid) < 0.45) waterline = other.liquid
                }
                const mix =
                  natural(surf.type) &&
                  dist < 0.26 &&
                  natural(closest.surf.type) &&
                  closest.surf.id !== surf.id
                const shade = stack.some(
                  (n) =>
                    n.base < mid + 0.02 && (n.heights[(i + 2) % 4] + n.heights[(i + 3) % 4]) / 2 > mid + 0.08,
                )
                const terrace =
                  natural(surf.type) &&
                  stack.length &&
                  stack.every((n) => n.base > mid + 0.08 || n.y < mid - 0.15)
                let color = source.clone()
                if (mix) color.lerp(closest.surf.color, 0.46)
                if (shade) color.multiplyScalar(0.62)
                if (terrace) color.multiplyScalar(1.13)
                if (waterline) {
                  if (waterline.type === LAVA) color.lerp(new T.Color('#6b3722'), 0.44)
                  else if (waterline.type === ACID) color.lerp(waterline.color, 0.22)
                  else color.multiplyScalar(0.68)
                }
                return { mix: mix || waterline || shade || terrace, color }
              })
        // Planks, paved floors and other deliberate hard joins keep their own edge.
        const blended = edgeStyles?.some((e) => e.mix)
        const colorAt = (i) => {
          if (!blended) return source
          const a = edgeStyles[i],
            b = edgeStyles[(i + 3) % 4]
          if (!a.mix) return b.color
          if (!b.mix) return a.color
          return a.color.clone().lerp(b.color, 0.5)
        }
        const surfaceInfo = [
          cell.cutCap ? 0 : surf.type,
          cell.cutCap
            ? near.reduce(
                (mask, rows, n) =>
                  rows.some((b) => b.cell.cutCap && Math.abs(b.y - y) < 0.025) ? mask : mask | (1 << n),
                0,
              )
            : liquid
              ? level
              : surf.liquid
                ? Math.max(...heights) + 0.02
                : 0,
          !cell.hideWater && (liquid || surf.liquid) ? 1 : 0,
          surf.rough,
        ]
        if (!blended) {
          for (const [a, b, c] of [
            [0, 2, 1],
            [0, 3, 2],
          ])
            ground.tri(points[a], points[b], points[c], source, source, source, ref, meta, surfaceInfo)
        } else {
          const middle = [x, heightAt(cell, x, z), z]
          // Move each interior point along its diagonal so blending never deforms a ramp.
          const inside = points.map(([X, Y, Z], i) => {
            const amount = 0.23 + hash(x, z, 501 + i) * 0.26
            return [lerp(X, x, amount), lerp(Y, middle[1], amount), lerp(Z, z, amount)]
          })
          for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4,
              a = points[i],
              b = points[j],
              c = inside[i],
              d = inside[j]
            ground.tri(a, c, b, colorAt(i), source, colorAt(j), ref, meta, surfaceInfo)
            ground.tri(b, c, d, colorAt(j), source, source, ref, meta, surfaceInfo)
            ground.tri(c, middle, d, source, source, source, ref, meta, surfaceInfo)
          }
        }
      }
      const sideInfo = [-surf.type, 0, 0, 0]
      for (let i = 0; i < 4; i++) {
        const side = sides[i],
          a = points[i],
          b = points[(i + 1) % 4]
        // The most common case in a large plain is a covered vertical wall.
        const adjacent = near[i]
        if (
          adjacent.length === 1 &&
          adjacent[0].base <= base &&
          adjacent[0].heights[(i + 3) % 4] >= a[1] &&
          adjacent[0].heights[(i + 2) % 4] >= b[1]
        )
          continue
        const material = definition(cell.faces?.[side] || cell.mat || surf.id)
        const bright = material.color.clone().multiplyScalar(0.91 + hash(x, z, i + 32) * 0.12),
          dark = bright.clone().multiplyScalar(0.69)
        const hit = { cell, face: side, liquid: false }
        ground.accent = material.accent
        sideInfo[0] = -material.type
        sideInfo[3] = material.rough
        visibleBands(a, b, base, near[i], i, (p, q, r, s) => {
          if (q[1] - r[1] > 0.00001) ground.tri(p, q, r, bright, bright, dark, hit, meta, sideInfo)
          if (p[1] - s[1] > 0.00001) ground.tri(p, r, s, bright, dark, dark, hit, meta, sideInfo)
        })
      }
      // Bottoms of overhangs and map borders remain independently selectable.
      if (!cell.openBottom && !at(x, z).some((n) => n !== data && n.heights.every((h) => h === base))) {
        const pointsB = points.map(([X, Y, Z]) => [X, base, Z])
        const lower = definition(cell.faces?.bottom || cell.mat || surf.id)
        ground.accent = lower.accent
        const bottomRef = { cell, face: 'bottom', liquid: false },
          C = lower.color
        for (const [a, b, c] of [
          [0, 1, 2],
          [0, 2, 3],
        ])
          ground.tri(pointsB[a], pointsB[b], pointsB[c], C, C, C, bottomRef, meta, [
            -lower.type,
            0,
            0,
            lower.rough,
          ])
      }
      if (!cell.hideWater && options.waterView === 'under' && liquid) {
        animated = true
        // A sparse stream starts on the bed and ends at the waterline or
        // nearest solid above. Reduced motion keeps only the static refraction.
        if (liquid.type === WATER && !options.reducedMotion && hash(x, z, 99) < (short ? 0.24 : 0.43)) {
          const X = x + 0.55 * (hash(x, z, 92) - 0.5),
            Z = z + 0.55 * (hash(x, z, 98) - 0.5)
          const Y = heightAt(cell, X, Z) + 0.05
          let cap = level
          for (const other of at(x, z)) if (other !== data && other.base > Y) cap = Math.min(cap, other.base)
          if (cap > Y + 0.38) bubbles.push(X, Y, Z, cap - Y, salt)
        }
      }
      if (!cell.openTop && !cell.hideWater && options.waterView !== 'under' && (liquid || surf.liquid)) {
        const d = liquid || surf,
          info = d.d,
          tint = d.color,
          type = d.type >= WATER && d.type <= ACID ? d.type : WATER
        water.accent = d.accent
        const h = liquid ? level : y + 0.011
        const flow = cell.flow ?? info.flow
        const speed = num(cell.speed, num(info.speed, flow == null ? 0.0 : type === LAVA ? 0.45 : 1))
        const rad = (num(flow) * Math.PI) / 180
        const bank = near.reduce(
          (m, stack, i) =>
            stack.some(
              (n) =>
                (n.liquid?.type === type && Math.abs(n.level - h) < 0.07) ||
                (n.surf.type === type && Math.abs(n.y - h) < 0.07),
            )
              ? m
              : m + (1 << i),
          0,
        )
        const alpha = clamp(num(info.opacity, type === WATER ? 0.8 : 0.95), 0.025, 1)
        const params = [type, speed * Math.sin(rad), speed * Math.cos(rad), bank + alpha * 0.5]
        const hit = { cell, face: 'top', liquid: !!liquid }
        for (const [a, b, c] of [
          [0, 2, 1],
          [0, 3, 2],
        ]) {
          const clipped = liquid
            ? projectWater([points[a], points[b], points[c]], h)
            : [points[a], points[b], points[c]].map(([X, Y, Z]) => [X, Y + 0.011, Z])
          for (let j = 1; j < clipped.length - 1; j++) {
            const ps = [clipped[0], clipped[j], clipped[j + 1]]
            const colours = ps.map(([X, Y, Z]) => {
              const depth = clamp(Y - heightAt(cell, X, Z), 0, 2)
              return tint.clone().multiplyScalar(type === WATER ? 1.24 - 0.35 * depth : 1.04 - 0.09 * depth)
            })
            water.tri(...ps, ...colours, hit, meta, params)
          }
        }
        if (liquid)
          for (let i = 0; i < 4; i++) {
            if (!(bank & (1 << i))) continue
            const a = points[i],
              b = points[(i + 1) % 4]
            const floorH = Math.max(
              Math.min(a[1], b[1]),
              ...near[i].filter((n) => n.level != null && n.level < h).map((n) => n.level),
            )
            if (floorH >= h) continue
            visibleBands([a[0], h, a[2]], [b[0], h, b[2]], floorH, near[i], i, (p, q, r, s) => {
              const param = [-type, 0, Math.max(0.25, speed), -1]
              water.tri(p, q, r, tint, tint, tint, hit, meta, param)
              water.tri(p, r, s, tint, tint, tint, hit, meta, param)
            })
          }
      }
      // Preserve clean grid edges and flat liquid surfaces.
      if (!cell.openTop && !cell.cutCap && !short && !large && !liquid && !surf.liquid) {
        ground.accent = surf.accent
        dressCell(ground, cell, surf, source, meta, options.quality === 'high')
      }
      data.g1 = ground.faces.length * 3
      data.w1 = water.faces.length * 3
    }
    if (ground.faces.length) {
      const mesh = ground.mesh((solidMaterial ??= terrainMaterial(uniforms, false, ultra)), occluded)
      group.add(mesh)
      batch.g = mesh.geometry.index
    }
    if (water.faces.length) {
      const mesh = water.mesh((waterMaterial ??= terrainMaterial(uniforms, true, ultra)), occluded)
      group.add(mesh)
      // The translucent skin remains visible in Through mode, but taps,
      // marker rays, and dragging all land on the actual bed geometry.
      if (options.waterView === 'through') mesh.raycast = () => {}
      batch.w = mesh.geometry.index
      animated = true
    }
    for (const b of batch.blocks) {
      b.g = batch.g
      b.w = batch.w
    }
  }
  const extent = stacks.size
    ? { minX, minZ, maxX, maxZ, maxY }
    : { minX: -2, maxX: 2, minZ: -2, maxZ: 2, maxY: 0 }
  addEffects(group, world, getDef, options, timeSteps, extent, at)
  if (bubbles.length && !ultra) bubbleStream(group, bubbles, uniforms.tvClock)
  group.userData.diveTarget = (p) => {
    // An unselected overhead camera may be aimed at a deck. Peel back
    // the local obstruction in underwater mode without moving the camera.
    let bed = null
    for (const b of at(Math.round(p.x), Math.round(p.z))) {
      if (!b.liquid || b.cell.hideWater || b.cell.openTop || b.level > p.y + 0.05) continue
      if (!bed || b.level > bed.level) bed = b
    }
    if (!bed) return p
    const y = heightAt(bed.cell, p.x, p.z)
    return y < bed.level - 0.02 ? { x: p.x, z: p.z, y, cellId: bed.cell.id } : p
  }
  group.userData.animated = !ultra && (animated || timeSteps.length > 0)
  group.userData.setGrid = (v) => (uniforms.tvGrid.value = clamp(num(v), 0, 1))
  group.userData.setFocus = cutaway(batches, chunked ? pitch : Infinity, occluded, at)
  group.userData.tick = (t) => {
    uniforms.tvClock.value = t % 4096
    for (const step of timeSteps) step(t)
  }
  return group
}

// One transparent GPU draw for the whole region. No scene nodes or CPU
// transforms per bubble. Never considered by touch picking or character sight.
function bubbleStream(group, vertices, clock) {
  const geometry = new T.BufferGeometry()
  const data = new T.InterleavedBuffer(new Float32Array(vertices), 5)
  geometry.setAttribute('position', new T.InterleavedBufferAttribute(data, 3, 0))
  geometry.setAttribute('tvColumn', new T.InterleavedBufferAttribute(data, 2, 3))
  const uniforms = { time: clock, pixels: { value: 720 } }
  const material = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    uniforms,
    vertexShader: `
      attribute vec2 tvColumn;
      uniform float time;
      uniform float pixels;
      varying float opacity;
      void main(){
        float seed=tvColumn.y;
        float phase=fract(seed*9.7 + time*(.28+.34*seed)/max(.8,tvColumn.x));
        vec3 p=position;
        p.y+=tvColumn.x*phase;
        p.xz+=vec2(sin(time*1.73+seed*12.),cos(time*1.21+seed*18.))*.082;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        float size=pixels*projectionMatrix[1][1]*(.009+seed*.016)/max(.1,-mv.z);
        gl_PointSize=clamp(size,1.7,13.);
        opacity=smoothstep(.0,.16,phase)*(1.-smoothstep(.84,1.,phase))*smoothstep(.55,2.,size);
      }`,
    fragmentShader: `
      varying float opacity;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float arc=1.-smoothstep(.035,.142,abs(length(q)-.34));
        float dotLight=1.-smoothstep(0.,.18,length(q+vec2(.14,.18)));
        gl_FragColor=vec4(.77,.99,1.,opacity*(.29*arc+.58*dotLight));
      }`,
  })
  const obj = new T.Points(geometry, material)
  obj.frustumCulled = false
  obj.raycast = () => {}
  obj.onBeforeRender = (r) => {
    uniforms.pixels.value = r.domElement.height || 720
  }
  obj.renderOrder = 3
  group.add(obj)
}

// One GPU particle batch per effect. Time is the only vertex data that changes.
const effectIndex = {
  rain: 0,
  storm: 0,
  snowfall: 1,
  snow: 1,
  wind: 2,
  fog: 3,
  mist: 3,
  smoke: 4,
  fire: 5,
  embers: 6,
  sparkles: 7,
  bubbles: 8,
  waterfall: 9,
  ...Object.fromEntries(effectTypes),
}
// Nominal sprite size in grid units, motion cycles per second, particles per volume.
// Keep these in the same order as the semantic type indices in biomes.js.
const sparkProfile = [
  [0.36, 1.25, 56],
  [0.099, 0.4, 56],
  [0.57, 0.48, 56],
  [2, 0.105, 56],
  [1.1, 0.31, 56],
  [0.54, 1.02, 62],
  [0.052, 0.88, 56],
  [0.22, 0.7, 56],
  [0.19, 0.55, 56],
  [0.47, 1.7, 108],
  [0.26, 0.34, 48],
  [1.33, 0.085, 136],
  [0.78, 0.38, 76],
  [0.17, 0.34, 64],
  [0.12, 0.28, 92],
  [0.94, 0.51, 76],
  [0.22, 0.64, 92],
  [0.21, 0.16, 52],
  [0.46, 0.41, 28],
  [0.24, 0.37, 110],
  [0.091, 0.26, 81],
  [0.21, 0.88, 180],
  [0.29, 0.94, 121],
  [0.18, 0.75, 138],
  [0.73, 0.44, 94],
  [0.17, 0.22, 158],
  [0.18, 0.32, 162],
  [0.31, 0.55, 34],
  [0.5, 0.14, 102],
  [0.135, 0.83, 69],
  [0.19, 1.1, 108],
  [0.23, 0.53, 64],
  [0.21, 0.58, 163],
  [1.14, 0.24, 62],
]
const particleVertex = `
 attribute vec4 tvSeed;
 uniform float tvTime;
 uniform float tvHeight;
 uniform float tvSpeed;
 uniform float tvScale;
 uniform float tvWidth;
 uniform float tvFlow;
 uniform float tvPixels;
 uniform int tvType;
 varying float vAlpha;
 varying float vAge;
 varying float vScale;
 varying float vTwirl;
 varying float vTone;
 void main(){
   float life=tvTime*tvSpeed;
   float phase=fract(tvSeed.x+life*(.78+.45*tvSeed.y));
   vec3 p=position;
   float h=tvHeight;
   float size=tvScale*(.65+.75*tvSeed.z);
   float pulse=.5+.5*sin(life*2.+tvSeed.y*77.);
   vAlpha=smoothstep(0.,.08,phase)*(1.-smoothstep(.7,1.,phase));
   vec2 dir=vec2(sin(tvFlow),cos(tvFlow));
   const float tau=6.283185307;
   float orbit=tvSeed.w*tau+life;
   vTwirl=tvSeed.y*5.+life*1.5;
   vTone=tvSeed.z;
   vec2 axis=vec2(dir.y,-dir.x);
   if(tvType==10||tvType==17){
     p.y+=h*(.12+.68*tvSeed.y+.15*sin(orbit*3.));
     p.xz+=vec2(cos(orbit*2.4),sin(orbit*2.))*.2*tvWidth;
     vAlpha*=tvType==10?.24+.76*pow(pulse,2.):.86;
   }else if(tvType==11){
     // A folded curtain of moving vertical strands.
     float u=tvSeed.x*2.-1.;
     p.xz=axis*u*tvWidth+dir*.25*tvWidth*sin(u*5.+life*3.);
     p.y+=h*(tvSeed.z*.68+.21+.1*cos(u*6.+life*4.));
     vAlpha=.15+.39*pulse;
   }else if(tvType==12||tvType==22){
     p.xz*=.12+phase*phase*.58;
     p.y+=h*(phase*2.-phase*phase)*(.64+tvSeed.z*.4);
     p.xz+=dir*h*phase*phase*.08;
     if(tvType==12)size*=.49+phase*1.29;
   }else if(tvType==13||tvType==14||tvType==20||tvType==21){
     p.y+=h*(1.-phase);
     float wind=tvType==21?1.35:tvType==20?.25:.44;
     p.xz+=tvWidth*(wind*dir*(phase-.5)+axis*sin(orbit*5.+phase*4.)*.11);
     vTwirl+=1.35*sin(orbit*4.);
   }else if(tvType==15){
     p.y+=h*(tvSeed.z*.8+.1+.06*cos(phase*9.+orbit));
     p.xz+=dir*(phase-.5)*tvWidth*1.33;
   }else if(tvType==16||tvType==29||tvType==30){
     p.y+=h*(phase*(1.-phase)*3.9)*(.25+.75*tvSeed.x);
     p.xz*=.16+phase*.84;
     p.xz+=dir*tvWidth*phase*.3;
   }else if(tvType==18||tvType==19||tvType==24||tvType==31){
     float a=orbit+phase*(tvType==24?21.:9.);
     float r=tvType==18?.65:tvType==19?1.-phase:tvType==24?.14+.76*phase:.8;
     p.xz=vec2(sin(a),cos(a))*tvWidth*(r+.08*tvSeed.y);
     p.y+=h*(tvType==18?.43+.23*sin(orbit*3.):phase);
     if(tvType==24)size*=.3+phase*.88;
   }else if(tvType==23){
     p.y+=h*phase*(1.-phase)*4.*(.7+tvSeed.x*.38);
     p.xz=vec2(cos(tvSeed.w*tau),sin(tvSeed.w*tau))*tvWidth*phase*(.73+.25*tvSeed.y);
   }else if(tvType==25||tvType==26||tvType==32){
     float a=tvSeed.y*tau+life*(tvType==26?3.:.71);
     float ring=fract(life+floor(tvSeed.z*2.)*.5);
     if(tvType==25){
       p.xz=vec2(cos(a),sin(a))*tvWidth*(.91+.08*tvSeed.z);
       p.y+=.06+h*pow(phase,4.)*.78;
       vAlpha=.35+.6*pulse;
     }else if(tvType==26){
       p.xz=axis*(cos(a)*tvWidth*(.78+.25*tvSeed.z))+dir*.08*tvWidth*phase;
       p.y+=h*(.5+.45*sin(a));vAlpha=.39+.59*pulse;
     }else{
       p.xz=vec2(cos(a),sin(a))*tvWidth*ring;
       p.y+=.065+h*ring*.16;
       vAlpha=smoothstep(.0,.22,ring)*(1.-smoothstep(.66,1.,ring));
     }
   }else if(tvType==27){
     p.xz+=vec2(cos(orbit*2.3),sin(orbit*2.1))*.5*tvWidth;
     p.y+=h*(.52+.35*tvSeed.z+.09*sin(orbit*4.));
     vTwirl=sin(orbit*48.);
   }else if(tvType==28){
     float v=fract(tvSeed.w+life*.11);
     p.y+=h*v;
     p.xz=p.xz*(.52-.25*v)+dir*h*(.49-v)*.25;
     vAlpha=(.09+.22*pulse)*sin(v*3.14);
   }else if(tvType==33){
     p.xz*=.88+.19*pulse;
     p.y+=h*tvSeed.w*.7+.16*h*sin(orbit*3.);
     size*=1.+.5*pulse;
   }else if(tvType==0||tvType==9){
     p.y+=h*(1.-phase);
     p.xz+=dir*phase*(tvType==0?.25:.06);
   }else if(tvType==1){
     p.y+=h*(1.-phase);
     p.xz+=vec2(cos(tvSeed.z*50.+life*3.),sin(life*5.+tvSeed.y*33.))*.24;
   }else if(tvType==2){
     p.y+=h*(.25+.5*tvSeed.w+.09*sin(phase*7.4));
     p.xz+=dir*(phase-.5)*tvWidth*1.05;
   }else if(tvType==3){
     p.xz+=dir*(phase-.5)*tvWidth*.49;
     p.y+=h*(tvSeed.w*.81+.14*pulse);
     size*=.85+pulse*.7;
   }else if(tvType==4){
     p.xz*=.15+phase*.71;
     p.xz+=dir*phase*phase*.38;
     p.y+=h*phase;
     size*=.55+phase;
   }else if(tvType==5){
     p.xz*=.26*(1.-phase);
     p.x+=.067*tvWidth*sin(phase*6.+tvSeed.y*14.+life*4.);
     p.y+=h*(.045+phase*.87)*(.6+.45*tvSeed.z);
     size*=1.-phase*.6;
   }else if(tvType==6||tvType==8){
     p.xz+=dir*phase*.29;
     p.y+=h*phase;
   }else{
     p.y+=h*(tvSeed.w*.82+.14*phase);
     vAlpha*=pulse;
   }
   vec4 mv=modelViewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*mv;
   float distanceFactor=projectionMatrix[2][3]==-1.?max(.1,-mv.z):1.;
   float projected=tvPixels*projectionMatrix[1][1]*size/(2.*distanceFactor);
   gl_PointSize=clamp(projected,2.,144.);
   vAlpha*=clamp(projected*.67,0.,1.);
   vScale=gl_PointSize;vAge=phase;
 }
`
const particleFragment = `
 uniform int tvType;
 uniform vec3 tvTint;
 uniform float tvOpacity;
 varying float vAlpha;
 varying float vAge;
 varying float vScale;
 varying float vTwirl;
 varying float vTone;
 void main(){
   vec2 p=gl_PointCoord.xy*2.-1.;
   float alpha=vAlpha*tvOpacity;
   vec3 tint=tvTint;
   float r=length(p);
   float aa=1./max(vScale,1.);
   if(tvType==10||tvType==17||tvType==18){
     float glow=1.-smoothstep(.0,.93,r);
     float kernel=1.-smoothstep(.07,.16+aa,r);
     alpha*=glow*glow*.58+kernel;
     tint=mix(tvTint,vec3(1.),kernel*.8);
   }else if(tvType==11||tvType==28){
     float u=tvType==11?p.x:p.x-.23*p.y;
     alpha*=(1.-smoothstep(.01,tvType==11?.18:.41,abs(u)))*(1.-smoothstep(.2,.94,abs(p.y)));
     if(tvType==11)tint=mix(tvTint,vec3(.16,.43,1.),vTone);
   }else if(tvType==12||tvType==15||tvType==24||tvType==33){
     float d=tvType==15?length(vec2(p.x,p.y*2.)):r;
     alpha*=.43*(1.-smoothstep(.03,.96,d));
     tint*=.69+.49*vTone;
   }else if(tvType==13||tvType==14||tvType==20){
     vec2 leaf=mat2(cos(vTwirl),-sin(vTwirl),sin(vTwirl),cos(vTwirl))*p;
     float d=length(vec2(leaf.x*(1.4+vTone),leaf.y));
     alpha*=1.-smoothstep(.63,.84+aa,d);
     tint*=.79+.51*vTone;
     if(tvType==13)tint.g*=1.15-abs(leaf.x)*1.3;
   }else if(tvType==16||tvType==19||tvType==25||tvType==26||tvType==31||tvType==32){
     vec2 q=tvType==31?p:mat2(cos(vTwirl),-sin(vTwirl),sin(vTwirl),cos(vTwirl))*p;
     vec2 arm=abs(q);
     float star=1.-smoothstep(.037,.13+aa,min(arm.x,arm.y));
     float glow=1.-smoothstep(.02,.98,r);
     alpha*=glow*(.61*glow+.93*star);
     tint=mix(tvTint,vec3(1.),.3*star);
   }else if(tvType==21||tvType==22||tvType==23||tvType==30){
     float d=tvType==21?length(vec2(p.x,p.y*2.7)):length(vec2(p.x*1.8,p.y));
     alpha*=1.-smoothstep(.09,.83+aa,d);
     tint=mix(tvTint,vec3(1.),vTone*.64);
   }else if(tvType==27){
     float w=abs(p.x);
     float wing=abs(p.y+w*vTwirl*.61+.16*sin(w*7.));
     alpha*=(1.-smoothstep(.1,.18+aa,wing))*(1.-smoothstep(.64,.96,w));
   }else if(tvType==29){
     alpha*=1.-smoothstep(.25,.92,length(vec2(p.x*2.6,p.y)));
     tint=mix(tvTint,vec3(1.,.12,.01),vAge);
   }else if(tvType==0||tvType==9){
     float span=tvType==0?.05:.13;
     alpha*=(1.-smoothstep(span,span+aa*1.45,abs(p.x+p.y*(tvType==0?.15:.025))))*(1.-abs(p.y));
   }else if(tvType==2){
     alpha*=(1.-smoothstep(.02,.04+aa,abs(p.y+.17*p.x)))*(1.-abs(p.x));
   }else if(tvType==3||tvType==4)alpha*=.36*(1.-smoothstep(.05,.98,r));
   else if(tvType==5){
     alpha*=1.-smoothstep(.11,.94,r);
     tint=mix(tvTint*1.35+vec3(.35,.27,.08),tvTint*vec3(.97,.32,.15),vAge);
   }else if(tvType==8)alpha*=1.-smoothstep(.09,.12+aa,abs(r-.72));
   else if(tvType==7)alpha*=(1.-smoothstep(.01,.08+aa,min(abs(p.x),abs(p.y))))*(1.-smoothstep(.1,1.,r));
   else alpha*=1.-smoothstep(.42,.83,r);
   if(alpha<.008)discard;
   gl_FragColor=vec4(tint,alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`
function addEffects(group, world, getDef, options, steps, extent, at) {
  const { minX, minZ, maxX, maxZ, maxY } = extent,
    W = maxX - minX + 1,
    D = maxZ - minZ + 1
  const reduced = options.quality === 'low' || options.reducedMotion
  const roofMap = new Map()
  for (const item of world.items || []) {
    const def = getDef(item.asset, item.pin)
    if (def?.kind === 'roof' || def?.shape === 'house' || def?.shape === 'cottage') {
      const h = item.y + clamp(num(item.scale, 1), 0.05, 20) * (def.kind === 'roof' ? 0.2 : 1.75)
      const k = key(Math.round(item.x), Math.round(item.z))
      roofMap.set(k, Math.max(h, roofMap.get(k) ?? -Infinity))
    }
  }
  function effect(it, def, global, seed) {
    const e = { ...def, ...it },
      kind = e.shape || e.asset,
      scale = clamp(num(it.scale, 1), 0.04, 40)
    const radius = global ? Math.max(W, D) * 0.5 : clamp(num(e.radius, 1), 0.05, 40) * scale
    const h = global
      ? kind === 'fog' || kind === 'mist'
        ? 1.6
        : effectTypes.has(kind)
          ? num(e.height, 2.7)
          : 6
      : clamp(num(e.height, 1), 0.05, 50) * scale
    const opacity = clamp(num(e.opacity, 0.85), 0, 1),
      rate = clamp(num(e.speed, 1), 0, 8)
    const intensity = clamp(num(e.density, 0.75), 0, 1)
    const disabled = it.on === false || e.enabled === false || !intensity || !opacity
    if (disabled && (!options.build || global)) return
    const anchor = new T.Group()
    anchor.position.set(it.x, it.y, it.z)
    group.add(anchor)
    if (!global) {
      const target = new T.Mesh(
        new T.SphereGeometry(0.35, 8, 5),
        new T.MeshBasicMaterial({ transparent: true, opacity: 0.32, wireframe: true, depthWrite: false }),
      )
      // Raycaster still sees an invisible target without making an empty draw call.
      target.visible = disabled
      target.position.y = Math.min(h * 0.32, 0.42 * scale)
      target.scale.setScalar(Math.min(scale * 1.8, Math.max(scale, radius)))
      target.name = 'Effect target'
      target.userData = { item: it, itemId: it.id }
      anchor.userData = { item: it, itemId: it.id }
      anchor.add(target)
    }
    if (disabled) return
    if (kind === 'lightning' || kind === 'storm') {
      const boltPos = []
      let X = 0,
        Z = 0,
        Y = h
      for (let j = 1; j <= 12; j++) {
        const x = radius * 0.34 * (hash(j, seed, 2) - 0.5),
          z = radius * 0.34 * (hash(j, seed, 4) - 0.5)
        const y = h * (1 - j / 12)
        boltPos.push(X, Y, Z, x, y, z)
        if (j % 3 === 0) boltPos.push(x, y, z, x + radius * 0.25, y - h * 0.16, z + 0.16)
        X = x
        Y = y
        Z = z
      }
      const line = new T.LineSegments(
        new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(boltPos, 3)),
        new T.LineBasicMaterial({
          color: asColor(e.color, '#dae7ff'),
          transparent: true,
          opacity,
          depthWrite: false,
        }),
      )
      line.raycast = () => {}
      anchor.add(line)
      steps.push((t) => {
        const pulse = t * rate * 0.2
        line.material.opacity = options.reducedMotion ? 0.35 : opacity * Math.exp(-(pulse % 1) * 16)
        if (global) {
          line.position.x = (hash(seed, Math.floor(pulse)) - 0.5) * W * 0.7
          line.position.z = (hash(seed, Math.floor(pulse), 13) - 0.5) * D * 0.7
        }
      })
      if (kind === 'lightning') return
    }
    const type = Object.hasOwn(effectIndex, kind) ? effectIndex[kind] : 7
    const [size, speed, baseCount] = sparkProfile[type]
    const perTile = type === 3 || type === 15 ? 0.85 : type === 27 ? 0.36 : type === 21 ? 8 : 4.8
    const count = Math.ceil(
      (global ? Math.min(3600, W * D * perTile) : baseCount) *
        intensity *
        (options.quality === 'ultra' ? 0.12 : reduced ? 0.44 : 1),
    )
    const positions = [],
      seeds = []
    for (let i = 0; i < count; i++) {
      const theta = hash(seed, i, 1) * Math.PI * 2,
        dist = Math.sqrt(hash(seed, i, 2)) * radius
      let x = dist * Math.cos(theta),
        z = dist * Math.sin(theta),
        y = 0
      if (global) {
        x = (hash(seed, i, 1) - 0.5) * W
        z = (hash(seed, i, 2) - 0.5) * D
        const X = Math.round(x + it.x),
          Z = Math.round(z + it.z)
        const stack = at(X, Z),
          c = stack[stack.length - 1]
        if (!c || c.cell.openTop) continue
        y = Math.max(roofMap.get(key(X, Z)) ?? -Infinity, c.level ?? c.y)
      } else if (type === 9) {
        const angle = (num(e.rot) * Math.PI) / 180
        x = (hash(seed, i, 1) - 0.5) * radius
        z = -Math.sin(angle) * x
        x *= Math.cos(angle)
      }
      positions.push(x, y, z)
      seeds.push(hash(seed, i, 3), hash(seed, i, 4), hash(seed, i, 5), hash(seed, i, 6))
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('tvSeed', new T.Float32BufferAttribute(seeds, 4))
    const tint = [
      '#bbdef5',
      '#f1f5fc',
      '#fff2ca',
      '#bfd8d0',
      '#797475',
      '#ff992b',
      '#ffac6a',
      '#fce29b',
      '#b8e2ff',
      '#9cd8eb',
    ][type]
    const uniforms = {
      tvTime: { value: 0 },
      tvType: { value: type },
      tvPixels: { value: 720 },
      tvHeight: { value: h },
      tvTint: { value: asColor(e.color, tint || '#f6d58b') },
      tvOpacity: { value: opacity },
      tvFlow: { value: ((num(e.flow) + num(e.rot)) * Math.PI) / 180 },
      tvWidth: { value: global ? Math.min(radius * 0.3, 2.2) : radius },
      tvSpeed: { value: speed * rate },
      tvScale: { value: size * scale },
    }
    const particles = new T.Points(
      geometry,
      new T.ShaderMaterial({
        uniforms,
        vertexShader: particleVertex,
        fragmentShader: particleFragment,
        transparent: true,
        depthWrite: false,
        blending: [6, 7, 10, 11, 16, 18, 19, 25, 26, 28, 29, 31, 32].includes(type)
          ? T.AdditiveBlending
          : T.NormalBlending,
      }),
    )
    particles.renderOrder = 4
    particles.onBeforeRender = (renderer) => {
      uniforms.tvPixels.value = renderer.domElement.height || 720
    }
    particles.raycast = () => {}
    particles.frustumCulled = false
    anchor.add(particles)
    steps.push((t) => {
      uniforms.tvTime.value = options.reducedMotion ? 0.5 : t % 4096
    })
  }
  let idx = 0
  for (const item of world.items || []) {
    const d = getDef(item.asset, item.pin)
    if (d?.kind === 'effect') effect(item, d, false, ++idx)
  }
  const weather = world.weather
  if (
    options.quality !== 'ultra' &&
    weather &&
    weather !== 'clear' &&
    world.cells.length &&
    options.waterView !== 'under'
  ) {
    effect(
      { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, y: 0, asset: weather, shape: weather, on: true },
      getDef(weather) || {},
      true,
      5000,
    )
  }
}

export function previewGround(def, instance = {}) {
  const d = { ...def, ...instance },
    cells = [],
    items = []
  const isEffect = d.kind === 'effect',
    type = family(d, d.id),
    liquid = d.liquid ?? (type >= WATER && type <= ACID)
  const name = d.id || 'preview'
  for (let z = -1; z <= 1; z++)
    for (let x = -1; x <= 1; x++) {
      const cell = { x, z, y: 0, base: -0.27, mat: isEffect ? 'stone' : name }
      if (!isEffect && liquid)
        Object.assign(cell, { mat: 'sand', liquid: name, y: -0.21, level: 0, flow: num(d.flow) })
      cells.push(cell)
    }
  if (isEffect) items.push({ id: 'preview', asset: name, x: 0, z: 0, y: 0.02, scale: 1, ...instance })
  return buildTerrain({ cells, items }, (id) => (id === name ? d : null), { grid: 0.18, quality: 'high' })
}
