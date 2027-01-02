// GLSL functions that Slang has no WGSL version of in its GLSL library.
float mix_(float a,float b,float t){return lerp(a,b,t);}
vector<float,N> mix_<let N:int>(vector<float,N> a,vector<float,N> b,float t){return lerp(a,b,vector<float,N>(t));}
vector<float,N> mix_<let N:int>(vector<float,N> a,vector<float,N> b,vector<float,N> t){return lerp(a,b,t);}
#define mix mix_
vec4 tex_(sampler2D s,vec2 p){
#ifdef STAGE_FRAGMENT
  return s.SampleBias(p,FINER.x);
#else
  return s.SampleLevel(p,0.);
#endif
}
#ifdef STAGE_FRAGMENT
vec4 tex_(sampler2D s,vec2 p,float bias){return s.SampleBias(p,bias+FINER.x);}
#endif
float tex_(sampler2DShadow s,vec3 p){return s.SampleCmpLevelZero(p.xy,p.z);}
#define texture2D tex_
#define texture tex_
vec4 texLod_(sampler2D s,vec2 p,float l){return s.SampleLevel(p,l);}
vec4 texLod_(sampler2DArray s,vec3 p,float l){return s.SampleLevel(p,l);}
#define textureLod texLod_
vec4 depthAt_(sampler2D s,vec2 p){return s.SampleLevel(p,0.);}
vec4 depthAt_(sampler2D s,vec2 p,float l){return s.SampleLevel(p,l);}
#ifdef STAGE_FRAGMENT
vec4 texGrad_(sampler2D s,vec2 p,vec2 x,vec2 y){return s.SampleGrad(p,x*FINER.y,y*FINER.y);}
vec4 texGrad_(sampler2DArray s,vec3 p,vec2 x,vec2 y){return s.SampleGrad(p,x*FINER.y,y*FINER.y);}
#define textureGrad texGrad_
#endif
#define V(N) vector<float,N>
float mod_(float a,float b){return a-b*floor(a/b);}
V(N) mod_<let N:int>(V(N) a,float b){return a-b*floor(a/b);}
V(N) mod_<let N:int>(V(N) a,V(N) b){return a-b*floor(a/b);}
#define mod mod_
float isq_(float a){return rsqrt(a);}
V(N) isq_<let N:int>(V(N) a){return rsqrt(a);}
#define inversesqrt isq_
float clamp_(float a,float b,float c){return min(max(a,b),c);}
int clamp_(int a,int b,int c){return a<b?b:a>c?c:a;}
V(N) clamp_<let N:int>(V(N) a,float b,float c){return min(max(a,V(N)(b)),V(N)(c));}
V(N) clamp_<let N:int>(V(N) a,V(N) b,V(N) c){return min(max(a,b),c);}
#define clamp clamp_
float max_(float a,float b){return max(a,b);}
int max_(int a,int b){return max(a,b);}
V(N) max_<let N:int>(V(N) a,float b){return max(a,V(N)(b));}
V(N) max_<let N:int>(V(N) a,V(N) b){return max(a,b);}
float min_(float a,float b){return min(a,b);}
int min_(int a,int b){return min(a,b);}
V(N) min_<let N:int>(V(N) a,float b){return min(a,V(N)(b));}
V(N) min_<let N:int>(V(N) a,V(N) b){return min(a,b);}
#define max max_
#define min min_
float atan_(float a){return atan(a);}
float atan_(float y,float x){return atan2(y,x);}
#define atan atan_
mat2 outer_(vec2 a,vec2 b){return mat2(a*b.x,a*b.y);}
#define outerProduct outer_
float det_(mat2 m){return m[0][0]*m[1][1]-m[1][0]*m[0][1];}
#define determinant det_
#ifdef STAGE_FRAGMENT
// Differences within each pair of pixels. One for all four of a square shows as squares on rough rock.
float dx_(float a){return ddx_fine(a);}
V(N) dx_<let N:int>(V(N) a){return ddx_fine(a);}
float dy_(float a){return ddy_fine(a);}
V(N) dy_<let N:int>(V(N) a){return ddy_fine(a);}
float fw_(float a){return FINER.y*(abs(ddx(a))+abs(ddy(a)));}
V(N) fw_<let N:int>(V(N) a){return FINER.y*(abs(ddx(a))+abs(ddy(a)));}
#define dFdx dx_
#define dFdy dy_
#define fwidth fw_
#endif
ivec2 size_(sampler2D s,int l){uint w,h; s.GetDimensions(w,h); return ivec2(int(w),int(h))>>l;}
ivec2 size_(sampler2DShadow s,int l){uint w,h; s.GetDimensions(w,h); return ivec2(int(w),int(h))>>l;}
#define textureSize size_
vec4 fetch_(sampler2D s,ivec2 p,int l){return depthAt_(s,(vec2(p)+.5)/vec2(size_(s,l)));}
// Slang splits a shadow map in texture $0 and sampler $1, and its own Load() then reads the place from $1.
float fetch_(sampler2DShadow s,ivec2 p,int l){__intrinsic_asm "textureLoad($0,$2,$3)";}
// A picture WebGPU cannot filter. Chrome counts a function that takes a sampler as used with all samplers it is ever given.
vec4 cell_(sampler2D s,ivec2 p,int l){__intrinsic_asm "textureLoad($0,$2,$3)";}
#define texelFetch fetch_
