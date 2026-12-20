export const source="7c0b3996b297504c",textures=["grain","forest","ridge","occlusion"],scene={vertex:`diagnostic(off,derivative_uniformity);
struct Scene{
tyrePlane:array<vec4f,66>,guidePanel:vec2f,guideAngles:vec4f,eye:vec3f,forward:vec3f,right:vec3f,up:vec3f,light:vec3f,downwind:vec2f,weather:vec4f,time:f32,transport:f32,season:f32,spraySpeed:f32,breath:vec3f,castShadow:i32,lens:vec2f,windTravel:vec2f,ranges:vec4f,sky:vec3f,horizon:vec3f,fill:vec3f,beam:vec3f,glow:vec3f,anchor:vec3f,sunView:mat3x3f,shadows:i32,twilight:f32,front:f32,detailLevel:f32,shelter:f32,seaAir:f32,snowRise:f32,roadFilm:vec3f,boreAxis:vec3f,vent:vec3f,tube:f32,lavaLight:vec2f,bore:vec4f,cloudTravel:vec2f,stormBank:vec4f,headlamp:vec4f,hdr:i32,}
struct Actor{
bones:array<mat4x4f,15>,chain:array<vec4f,8>,cogs:array<vec4f,3>,basis:mat3x3f,cockpit:vec4f,bikeSet:vec4f,trim:vec4f,origin:vec3f,opacity:f32,roadNormal:vec3f,shade:f32,fit:vec3f,kitIndex:f32,drive:vec3f,shifting:f32,accessory:vec3f,bib:i32,flutter:vec3f,hairColor:vec3f,shades:vec3f,jersey:vec3f,complexion:vec3f,helmet:vec3f,shoe:vec3f,paint:vec3f,brakes:vec2f,groom:vec2f,equipment:vec2f,finish:vec2f,freehub:vec2f,spin:vec2f,steer:vec2f,chassis:vec2f,}
;
struct Draw{
actor:i32,opacity:f32,record:u32,instanced:u32,}
@group(2)@binding(0)var<uniform>draw:Draw;
@group(3)@binding(0)var<storage,read>actors:array<Actor>;
fn actorData(i:u32)->Actor{
return actors[i];
}
fn actorSlot()->u32{
return select(draw.record,actorVarying,draw.instanced!=0u);
}
fn actorFade()->f32{
if(draw.instanced==1u){
return actors[actorSlot()].opacity;
}
if(draw.instanced==2u){
return actors[actorSlot()].shade;
}
return draw.opacity;
}
struct VertexOutput{
@location(0)point:vec3f,@location(1)N:vec3f,@location(2)tint:vec3f,@location(3)localPos:vec3f,@location(4)uv:vec2f,@location(5)@interpolate(flat)kind:i32,@builtin(position)gl_Position:vec4f,@location(6)@interpolate(flat)actorVarying:u32,}
@group(1)@binding(0)var<uniform>global:Scene;
var<private>p_1:vec3f;
var<private>n_1:vec3f;
var<private>rgb_1:vec3f;
var<private>st_1:vec3f;
var<private>point:vec3f;
var<private>N:vec3f;
var<private>tint:vec3f;
var<private>localPos:vec3f;
var<private>uv:vec2f;
var<private>kind:i32;
var<private>gl_InstanceIndex_1:u32;
var<private>gl_VertexIndex_1:u32;
var<private>gl_Position:vec4f;
var<private>actorVarying:u32;
fn gust(pos:vec2f)->f32{
var pos_1:vec2f;
var q:vec2f;
pos_1=pos;
let _e164=pos_1;
let _e165=global.windTravel;
q=((_e164-_e165)/vec2(64f));
let _e172=q;
let _e180=q;
return((0.61f*sin(dot(_e172,vec2f(17f,8f))))+(0.39f*sin(dot(_e180,vec2f(-9f,29f)))));
}
fn body(){
var j:i32;
var corner:i32;
var foot:vec4f;
var axis:vec4f;
var plane:vec4f;
var side:vec3f;
var local:f32;
var local_1:f32;
var h:f32;
var lamp:vec3f;
var ray:vec3f;
var rise:f32;
var line:vec3f;
var seen:f32;
var age:f32;
var elapsed:f32;
var exhale:f32;
var mouth:vec3f;
var puff:vec3f;
var age_1:f32;
var rise_1:f32;
var spray:vec3f;
var pos_2:vec3f;
var joint:i32;
var local_2:f32;
var local_3:f32;
var jaw:f32;
var leg:bool;
var upper:bool;
var local_4:f32;
var side_1:f32;
var local_5:f32;
var power:f32;
var local_6:f32;
var recruitment:f32;
var strain:f32;
var local_7:f32;
var local_8:f32;
var release:f32;
var reach:f32;
var cover:f32;
var local_9:f32;
var slack:f32;
var ripple:f32;
var cloth:f32;
var fold:f32;
var wrinkle:f32;
var b:mat4x4f;
var orientation:mat3x3f;
var squares:vec3f;
var arm:bool;
var local_10:i32;
var pivot:vec3f;
var q_1:vec3f;
var t:f32;
var cap:vec3f;
var local_11:i32;
var local_12:i32;
var lower:i32;
var q_2:vec3f;
var dist:f32;
var a:vec3f;
var b_1:vec3f;
var u:vec3f;
var v:vec3f;
var bend:vec3f;
var local_13:f32;
var local_14:f32;
var blend:f32;
var hip:vec3f;
var seat:vec3f;
var seatNormal:vec3f;
var local_15:f32;
var blend_1:f32;
var local_16:f32;
var local_17:f32;
var local_18:f32;
var occluded:f32;
var pit:vec3f;
var underarm:f32;
var part:i32;
var local_19:i32;
var local_20:i32;
var crank:mat2x2f;
var section:vec2f;
var axle:vec2f;
var radius:f32;
var local_21:f32;
var local_22:f32;
var local_23:f32;
var inner:f32;
var local_24:f32;
var local_25:f32;
var sink:f32;
var mid:f32;
var tall:f32;
var local_26:vec3f;
var rolling:mat2x2f;
var local_27:f32;
var steering:mat2x2f;
var k:i32;
var cassette:mat2x2f;
var k_1:i32;
var arc:vec4f;
var angle:f32;
var normal:vec2f;
var run:f32;
var axis_1:vec2f;
var rot:vec2f;
var swing:mat2x2f;
var weight:f32;
var angle_1:f32;
var squeeze:mat2x2f;
var local_28:vec3f;
var local_29:vec3f;
var local_30:f32;
var steering_1:mat2x2f;
var local_31:vec3f;
var local_32:vec3f;
var local_33:f32;
var local_34:f32;
var local_35:f32;
var local_36:f32;
var profile:f32;
var head:f32;
var deck:f32;
var stack:f32;
var local_37:f32;
var radial:vec2f;
var radius_1:f32;
var arch:f32;
var flex:f32;
var local_38:f32;
var ray_1:vec3f;
var ripple_1:f32;
var pressure:f32;
var fade:f32;
var push:f32;
var bend_1:f32;
var along:vec3f;
var side_2:vec3f;
var t_1:f32;
var slack_1:f32;
var angle_2:f32;
var pitch:f32;
var radial_1:vec3f;
var wave:f32;
var ripple_2:f32;
var spinAngle:f32;
var blade:vec2f;
var local_39:f32;
var alert:f32;
var phase:f32;
var walk:f32;
var gait:f32;
var stroke:f32;
var local_40:f32;
var journey:f32;
var a_1:f32;
var seed:f32;
var swell:f32;
var local_41:f32;
var a_2:f32;
var turn:mat2x2f;
var local_42:vec2f;
var center:vec2f;
var local_43:vec2f;
var roll:f32;
var t_2:f32;
var w:f32;
var angle_3:f32;
var side_3:vec2f;
var lift:f32;
var local_44:f32;
var lift_1:f32;
var flap:f32;
var away:vec2f;
var a_3:f32;
var orbit:mat2x2f;
var local_45:vec2f;
var age_2:f32;
var a_4:f32;
var size:f32;
var drift:f32;
var heat:f32;
var a_5:f32;
var arc_1:f32;
var radius_2:f32;
var here:bool;
var pick:i32;
var local_46:f32;
var local_47:f32;
var a_6:f32;
var d:vec3f;
var z:f32;
let _e162=rgb_1;
tint=_e162;
let _e163=n_1;
N=_e163;
let _e164=st_1;
kind=i32((_e164.z+0.5f));
let _e169=st_1;
uv=_e169.xy;
let _e171=p_1;
point=_e171;
let _e172=p_1;
localPos=_e172;
let _e173=draw.actor;
if(_e173==6i){
{
let _e178=gl_InstanceIndex_1;
j=(3i*i32(_e178));
let _e183=gl_VertexIndex_1;
corner=(i32(_e183)%6i);
let _e188=j;
let _e190=global.tyrePlane[_e188];
foot=_e190;
let _e192=j;
let _e196=global.tyrePlane[(_e192+1i)];
axis=_e196;
let _e198=j;
let _e202=global.tyrePlane[(_e198+2i)];
plane=_e202;
let _e204=axis;
let _e206=plane;
side=cross(_e204.xyz,_e206.xyz);
let _e210=corner;
let _e213=corner;
let _e217=corner;
if(((_e210==1i)||(_e213==2i))||(_e217==4i)){
local=1f;
}
else{
local= -1f;
}
let _e225=local;
let _e226=corner;
let _e229=corner;
let _e233=corner;
if(((_e226==0i)||(_e229==1i))||(_e233==3i)){
local_1= -1f;
}
else{
local_1=1f;
}
let _e241=local_1;
uv=vec2f(_e225,_e241);
let _e244=foot;
tint.x=_e244.w;
let _e246=gl_VertexIndex_1;
if(i32(_e246)<6i){
{
kind=60i;
let _e251=uv;
uv=(_e251*vec2f(0.54f,1.22f));
let _e256=foot;
let _e258=side;
let _e259=uv;
let _e263=axis;
let _e265=uv;
point=((_e256.xyz+(_e258*_e259.x))+(_e263.xyz*_e265.y));
}
}
else{
{
kind=61i;
let _e273=plane;
let _e275=plane;
h=(0.874f*sqrt(max(0f,(1f-(_e273.w*_e275.w)))));
let _e283=foot;
let _e285=axis;
let _e290=side;
let _e292=plane;
let _e297=plane;
let _e299=h;
lamp=(((_e283.xyz-(_e285.xyz*0.233f))+(_e290*(0.874f*_e292.w)))-(_e297.xyz*_e299));
let _e303=global.eye;
let _e304=lamp;
ray=(_e303-_e304);
let _e307=ray;
let _e308=plane;
rise=dot(_e307,_e308.xyz);
let _e312=ray;
let _e313=plane;
let _e315=rise;
line=(_e312-(_e313.xyz*_e315));
let _e319=line;
let _e321=line;
let _e322=line;
line=(_e319*inverseSqrt(max(0.0001f,dot(_e321,_e322))));
let _e327=axis;
let _e330=axis;
let _e332=line;
seen=(_e327.w*max(0f,-(dot(_e330.xyz,_e332))));
let _e338=seen;
let _e341=rise;
let _e342=h;
if((_e338<0.01f)||(_e341<=_e342)){
{
gl_Position=vec4f(0f,0f,2f,1f);
return;
}
}
let _e351=lamp;
let _e352=ray;
let _e353=h;
let _e354=rise;
let _e358=line;
let _e359=uv;
let _e365=line;
let _e366=plane;
let _e369=uv;
point=(((_e351+(_e352*(_e353/_e354)))+((_e358*_e359.y)*0.97f))+((cross(_e365,_e366.xyz)*_e369.x)*0.16f));
let _e376=tint;
let _e378=seen;
tint.x=(_e376.x*_e378);
}
}
}
}
else{
let _e380=draw.actor;
if(_e380==5i){
{
let _e383=global.time;
let _e386=n_1;
let _e391=n_1;
age=fract(((_e383*(2.18f+(0.32f*_e386.y)))+_e391.x));
let _e396=age;
let _e399=n_1;
elapsed=(_e396/(2.18f+(0.32f*_e399.y)));
let _e408=global.breath;
let _e410=elapsed;
let _e413=global.breath;
exhale=smoothstep(-0.12f,0.73f,-(cos((_e408.x-(_e410*(1.61f+(3.82f*_e413.y)))))));
let _e425=actors[actorSlot()].bones[1];
let _e427=n_1;
mouth=(_e425*vec4f((0.024f*(_e427.z-0.5f)),-0.051f,0.118f,1f)).xyz;
let _e444=actors[actorSlot()].bones[1][2];
let _e446=elapsed;
let _e450=global.breath;
puff=((_e444.xyz*_e446)*(0.41f+(0.44f*_e450.y)));
let _e457=puff;
let _e459=n_1;
let _e463=age;
puff.x=(_e457.x+(((_e459.z-0.5f)*_e463)*0.41f));
let _e469=puff;
let _e471=elapsed;
let _e474=n_1;
puff.y=(_e469.y+(_e471*(0.5f+(0.36f*_e474.y))));
let _e481=puff;
let _e483=elapsed;
let _e484=age;
let _e486=global.breath;
puff.z=(_e481.z-(((_e483*_e484)*_e486.z)*0.33f));
let _e492=st_1;
uv=(_e492.xy*2.17f);
let _e496=actors[actorSlot()].origin;
let _e497=actors[actorSlot()].basis;
let _e498=mouth;
let _e499=puff;
let _e503=global.right;
let _e504=uv;
let _e507=global.up;
let _e508=uv;
let _e514=age;
point=((_e496+(_e497*(_e498+_e499)))+(((_e503*_e504.x)+(_e507*_e508.y))*(0.038f+(0.15f*_e514))));
let _e519=point;
let _e521=point;
let _e523=global.downwind;
let _e524=global.weather;
let _e527=elapsed;
let _e529=age;
let _e533=(_e521.xz+((((_e523*_e524.w)*_e527)*_e529)*1.13f));
point.x=_e533.x;
point.z=_e533.y;
let _e539=exhale;
let _e541=age;
let _e546=global.breath;
tint.x=((_e539*(1f-_e541))*(0.58f+(0.42f*_e546.y)));
kind=52i;
}
}
else{
let _e552=draw.actor;
if(_e552==4i){
{
let _e555=global.time;
let _e557=n_1;
let _e561=n_1;
let _e564=actors[actorSlot()].origin;
age_1=fract((((_e555*(2.1f+_e557.z))+_e561.x)+(_e564.x*0.0002f)));
let _e572=age_1;
let _e575=age_1;
let _e580=n_1;
let _e585=global.spraySpeed;
rise_1=((((4f*_e572)*(1f-_e575))*(0.13f+(0.58f*_e580.z)))*_e585);
let _e588=n_1;
let _e592=age_1;
let _e596=rise_1;
let _e597=p_1;
let _e601=age_1;
let _e604=global.spraySpeed;
spray=vec3f((((_e588.y-0.5f)*_e592)*0.67f),_e596,((_e597.z-0.15f)-(_e601*(0.31f+(1.32f*_e604)))));
let _e611=actors[actorSlot()].origin;
let _e612=actors[actorSlot()].basis;
let _e613=spray;
let _e616=global.right;
let _e617=uv;
let _e620=global.up;
let _e621=uv;
let _e627=age_1;
point=((_e611+(_e612*_e613))+(((_e616*_e617.x)+(_e620*_e621.y))*(0.014f+(0.018f*_e627))));
let _e632=point;
let _e634=point;
let _e636=global.downwind;
let _e637=global.weather;
let _e640=age_1;
let _e642=age_1;
let _e646=(_e634.xz+((((_e636*_e637.w)*_e640)*_e642)*0.32f));
point.x=_e646.x;
point.z=_e646.y;
let _e653=age_1;
let _e655=global.spraySpeed;
tint.x=((1f-_e653)*_e655);
}
}
else{
let _e657=draw.actor;
if(_e657>0i){
{
let _e660=p_1;
pos_2=_e660;
uv=vec2(0f);
let _e664=draw.actor;
if(_e664==2i){
{
let _e667=st_1;
joint=i32((_e667.x+0.5f));
let _e673=rgb_1;
let _e678=actors[actorSlot()].bib;
let _e682=rgb_1;
let _e687=actors[actorSlot()].fit;
let _e693=joint;
let _e696=st_1;
let _e701=st_1;
let _e703=actors[actorSlot()].groom;
if((((_e673.x== -2f)&&(_e678==0i))||((_e682.x== -3f)&&(_e687.z==0f)))||(((_e693==1i)&&(_e696.y>0f))&&(_e701.y!=_e703.x))){
{
gl_Position=vec4f(0f,0f,2f,1f);
return;
}
}
let _e713=joint;
if(_e713==1i){
{
let _e716=rgb_1;
let _e721=actors[actorSlot()].fit;
if((_e716.x== -3f)&&(_e721.z==2f)){
{
let _e727=pos_2;
let _e735=p_1;
pos_2.y=(_e727.y-(0.011f*(1f-smoothstep(-0.094f,-0.054f,_e735.y))));
let _e742=pos_2;
pos_2.z=(_e742.z+0.004f);
}
}
let _e746=rgb_1;
let _e751=rgb_1;
let _e756=rgb_1;
if(((_e746.x== -1f)&&(_e751.y>0f))||(_e756.x== -3f)){
{
let _e763=pos_2;
let _e766=actors[actorSlot()].fit;
let _e772=p_1;
pos_2.x=(_e763.x*(1f+(_e766.y*(1f-smoothstep(-0.08f,0.014f,_e772.y)))));
let _e780=pos_2;
let _e782=actors[actorSlot()].groom;
if(_e782.y==2f){
local_3=0.91f;
}
else{
let _e787=actors[actorSlot()].groom;
if(_e787.y==1f){
local_2=1.043f;
}
else{
local_2=1f;
}
let _e794=local_2;
local_3=_e794;
}
let _e796=local_3;
pos_2.y=(_e780.y*_e796);
let _e798=actors[actorSlot()].fit;
let _e802=actors[actorSlot()].flutter;
let _e809=p_1;
jaw=((_e798.x*(0.0036f-(0.0014f*_e802.z)))*smoothstep(0.02f,0.08f,_e809.z));
let _e815=pos_2;
let _e817=jaw;
let _e823=p_1;
pos_2.y=(_e815.y-(_e817*(1f-smoothstep(-0.061f,-0.054f,_e823.y))));
}
}
let _e829=st_1;
if(_e829.y==2f){
let _e834=pos_2;
let _e837=actors[actorSlot()].flutter;
let _e840=global.time;
let _e847=p_1;
pos_2.x=(_e834.x+(((0.012f*_e837.x)*sin((_e840*5.7f)))*smoothstep(0.01f,0.13f,-(_e847.y))));
}
}
}
let _e853=joint;
let _e856=joint;
let _e860=joint;
let _e863=joint;
leg=(((_e853>=5i)&&(_e856<=6i))||((_e860>=11i)&&(_e863<=12i)));
let _e869=leg;
if _e869{
{
let _e870=joint;
let _e873=joint;
upper=((_e870==5i)||(_e873==11i));
let _e878=joint;
if(_e878<8i){
local_4= -1f;
}
else{
local_4=1f;
}
let _e885=local_4;
side_1=_e885;
let _e888=side_1;
let _e889=upper;
if _e889{
let _e890=actors[actorSlot()].drive;
local_5=_e890.x;
}
else{
let _e893=actors[actorSlot()].drive;
let _e897=actors[actorSlot()].drive;
local_5=((0.46f*_e893.x)+(0.89f*_e897.y));
}
let _e902=local_5;
power=max(0f,(_e888*_e902));
let _e908=p_1;
let _e914=upper;
if _e914{
local_6=0.209f;
}
else{
local_6=0.176f;
}
let _e918=local_6;
let _e919=p_1;
recruitment=(smoothstep(0.02f,0.082f,-(_e908.y))*(1f-smoothstep(0.125f,_e918,-(_e919.y))));
let _e926=actors[actorSlot()].fit;
let _e928=power;
let _e930=recruitment;
strain=((_e926.x*_e928)*_e930);
let _e934=pos_2;
let _e936=strain;
let _e937=upper;
if _e937{
local_7=0.0017f;
}
else{
local_7= -0.0013f;
}
let _e942=local_7;
pos_2.z=(_e934.z+(_e936*_e942));
let _e946=pos_2;
let _e950=strain;
pos_2.x=(_e946.x*(1f+(0.011f*_e950)));
}
}
let _e954=joint;
if(_e954==10i){
let _e958=pos_2;
let _e960=actors[actorSlot()].shifting;
let _e965=p_1;
pos_2.x=(_e958.x-((_e960*0.009f)*smoothstep(0.01f,0.035f,_e965.z)));
}
let _e970=joint;
let _e973=joint;
let _e977=st_1;
if(((_e970==4i)||(_e973==10i))&&(_e977.y!=0f)){
{
let _e983=joint;
if(_e983==4i){
let _e986=actors[actorSlot()].flutter;
local_8= -(_e986.y);
}
else{
let _e989=actors[actorSlot()].flutter;
local_8=_e989.y;
}
let _e992=local_8;
release=max(0f,_e992);
let _e995=pos_2;
let _e997=pos_2;
let _e999=st_1;
let _e1001=release;
let _e1003=mix(_e997.xy,_e999.yz,vec2(_e1001));
pos_2.x=_e1003.x;
pos_2.y=_e1003.y;
let _e1008=actors[actorSlot()].brakes;
let _e1012=p_1;
if((_e1008.x>0f)&&(_e1012.z> -0.003f)){
{
let _e1020=st_1;
reach=smoothstep(0.014f,0.084f,abs(_e1020.y));
let _e1028=p_1;
let _e1031=actors[actorSlot()].brakes;
let _e1035=release;
cover=((smoothstep(-0.003f,0.006f,_e1028.z)*_e1031.x)*(1f-_e1035));
let _e1040=pos_2;
let _e1042=cover;
let _e1043=reach;
let _e1047=actors[actorSlot()].brakes;
pos_2.z=(_e1040.z+((_e1042*_e1043)*(0.033f+(0.013f*_e1047.y))));
let _e1054=pos_2;
let _e1056=cover;
let _e1057=reach;
let _e1060=actors[actorSlot()].brakes;
pos_2.y=(_e1054.y+((_e1056*_e1057)*((0.043f*_e1060.y)-0.008f)));
}
}
}
}
let _e1067=rgb_1;
let _e1072=rgb_1;
let _e1077=rgb_1;
if(((_e1067.x== -1f)&&(_e1072.y==0f))&&(_e1077.z==0f)){
{
let _e1082=joint;
if(_e1082==0i){
let _e1087=p_1;
let _e1093=p_1;
local_9=(smoothstep(0.17f,0.26f,_e1087.y)*(1f-smoothstep(0.44f,0.54f,_e1093.y)));
}
else{
let _e1103=p_1;
let _e1111=p_1;
local_9=((0.37f*smoothstep(-0.16f,-0.095f,_e1103.y))*(1f-smoothstep(-0.082f,0.03f,_e1111.y)));
}
let _e1117=local_9;
slack=_e1117;
let _e1119=pos_2;
let _e1123=pos_2;
let _e1128=global.time;
let _e1132=actors[actorSlot()].drive;
let _e1137=pos_2;
let _e1141=global.time;
ripple=(sin(((((_e1119.x*87f)+(_e1123.y*51f))+(_e1128*17f))+_e1132.x))+(0.46f*sin(((_e1137.z*102f)-(_e1141*24f)))));
let _e1149=slack;
let _e1152=actors[actorSlot()].flutter;
let _e1159=global.weather;
cloth=((_e1149*(1f-(0.41f*_e1152.z)))*(1f-(0.62f*_e1159.x)));
let _e1165=pos_2;
let _e1166=N;
let _e1167=actors[actorSlot()].flutter;
let _e1171=cloth;
let _e1173=ripple;
pos_2=(_e1165+(_e1166*(((_e1167.x*0.00175f)*_e1171)*_e1173)));
let _e1177=joint;
if(_e1177==0i){
{
let _e1180=p_1;
let _e1185=p_1;
let _e1191=actors[actorSlot()].drive;
let _e1194=p_1;
fold=(((_e1180.y-0.255f)-(0.47f*abs(_e1185.x)))+((0.008f*_e1191.x)*_e1194.x));
let _e1202=fold;
let _e1206=cloth;
let _e1210=p_1;
wrinkle=(((1f-smoothstep(0f,0.033f,abs(_e1202)))*_e1206)*smoothstep(0.04f,0.12f,abs(_e1210.x)));
let _e1216=pos_2;
let _e1217=N;
let _e1218=wrinkle;
pos_2=(_e1216+((_e1217*_e1218)*0.0021f));
let _e1224=N;
let _e1226=wrinkle;
let _e1227=fold;
N.y=(_e1224.y+(_e1226*clamp((_e1227*123f),-0.14f,0.14f)));
}
}
}
}
let _e1236=joint;
let _e1238=actors[actorSlot()].bones[_e1236];
b=_e1238;
let _e1240=b;
let _e1241=pos_2;
pos_2=(_e1240*vec4f(_e1241.x,_e1241.y,_e1241.z,1f)).xyz;
let _e1249=global.castShadow;
if(_e1249==0i){
{
let _e1252=b;
orientation=mat3x3f(_e1252[0].xyz,_e1252[1].xyz,_e1252[2].xyz);
let _e1265=b[0];
let _e1269=b[0];
let _e1274=b[1];
let _e1278=b[1];
let _e1283=b[2];
let _e1287=b[2];
squares=vec3f(dot(_e1265.xyz,_e1269.xyz),dot(_e1274.xyz,_e1278.xyz),dot(_e1283.xyz,_e1287.xyz));
let _e1292=orientation;
let _e1293=N;
let _e1294=squares;
N=(_e1292*(_e1293/max(_e1294,vec3(0.001f))));
let _e1300=joint;
let _e1303=joint;
let _e1307=joint;
let _e1311=joint;
arm=((((_e1300==2i)||(_e1303==3i))||(_e1307==8i))||(_e1311==9i));
let _e1316=joint;
let _e1319=joint;
let _e1323=joint;
let _e1327=rgb_1;
let _e1333=rgb_1;
let _e1338=rgb_1;
if((((((_e1316==0i)||(_e1319==2i))||(_e1323==8i))&&(_e1327.x== -1f))&&(_e1333.y==0f))&&(_e1338.z==0f)){
{
let _e1344=pos_2;
if(_e1344.x<0f){
local_10=2i;
}
else{
local_10=8i;
}
let _e1351=local_10;
let _e1354=actors[actorSlot()].bones[_e1351][3];
pivot=_e1354.xyz;
let _e1357=pos_2;
let _e1358=pivot;
q_1=(_e1357-_e1358);
let _e1364=q_1;
t=(1f-smoothstep(0.065f,0.128f,length(_e1364)));
let _e1369=q_1;
let _e1374=actors[actorSlot()].bones[0][1];
cap=(_e1369+(_e1374.xyz*0.036f));
let _e1381=cap;
cap.x=(_e1381.x*0.79f);
let _e1385=cap;
let _e1387=cap;
let _e1388=cap;
cap=(_e1385*inverseSqrt(max(0.0001f,dot(_e1387,_e1388))));
let _e1393=N;
let _e1394=cap;
let _e1395=t;
let _e1399=N;
let _e1400=cap;
N=mix(_e1393,_e1394,vec3((_e1395*smoothstep(-0.15f,0.68f,dot(_e1399,_e1400)))));
}
}
let _e1406=leg;
let _e1407=arm;
let _e1409=rgb_1;
let _e1415=rgb_1;
if(((_e1406||_e1407)&&(_e1409.x== -1f))&&(_e1415.y>0f)){
{
let _e1420=joint;
if(_e1420<8i){
local_11=3i;
}
else{
local_11=9i;
}
let _e1426=local_11;
let _e1427=leg;
if _e1427{
local_12=3i;
}
else{
local_12=0i;
}
let _e1431=local_12;
lower=(_e1426+_e1431);
let _e1434=pos_2;
let _e1436=lower;
let _e1439=actors[actorSlot()].bones[_e1436][3];
q_2=(_e1434-_e1439.xyz);
let _e1443=q_2;
dist=length(_e1443);
let _e1446=dist;
if(_e1446<0.114f){
{
let _e1450=lower;
let _e1455=actors[actorSlot()].bones[(_e1450-1i)][1];
a=normalize(_e1455.xyz);
let _e1460=lower;
let _e1463=actors[actorSlot()].bones[_e1460][1];
b_1= -(normalize(_e1463.xyz));
let _e1468=q_2;
let _e1469=a;
let _e1471=a;
let _e1472=q_2;
u=(_e1468-(_e1469*max(0f,dot(_e1471,_e1472))));
let _e1478=q_2;
let _e1479=b_1;
let _e1481=b_1;
let _e1482=q_2;
v=(_e1478-(_e1479*max(0f,dot(_e1481,_e1482))));
let _e1488=u;
let _e1489=v;
let _e1493=u;
let _e1495=v;
bend=mix(_e1488,_e1489,vec3(smoothstep(-0.03f,0.03f,(length(_e1493)-length(_e1495)))));
let _e1503=leg;
if _e1503{
local_13=0.062f;
}
else{
local_13=0.049f;
}
let _e1507=local_13;
let _e1508=leg;
if _e1508{
local_14=0.114f;
}
else{
local_14=0.09f;
}
let _e1512=local_14;
let _e1513=dist;
blend=(1f-smoothstep(_e1507,_e1512,_e1513));
let _e1517=N;
let _e1518=bend;
let _e1519=bend;
let _e1520=bend;
let _e1526=blend;
N=mix(_e1517,(_e1518*inverseSqrt(max(dot(_e1519,_e1520),0.00001f))),vec3(_e1526));
}
}
}
}
let _e1529=joint;
let _e1532=joint;
let _e1536=joint;
let _e1540=rgb_1;
let _e1545=rgb_1;
let _e1550=rgb_1;
if((((((_e1529==0i)||(_e1532==5i))||(_e1536==11i))&&(_e1540.z>0.1f))&&(_e1545.x<0.1f))&&(_e1550.x>0f)){
{
let _e1555=pos_2;
let _e1560=actors[actorSlot()].bones[0][3];
hip=(_e1555-_e1560.xyz);
let _e1564=hip;
let _e1565=hip;
seat=(_e1564-vec3f(clamp(_e1565.x,-0.051f,0.051f),0.015f,0.008f));
let _e1576=seat;
let _e1578=seat;
let _e1579=seat;
seatNormal=(_e1576*inverseSqrt(max(0.0001f,dot(_e1578,_e1579))));
let _e1585=joint;
if(_e1585==0i){
let _e1592=p_1;
local_15=(1f-smoothstep(-0.025f,0.07f,_e1592.y));
}
else{
let _e1600=p_1;
local_15=smoothstep(-0.118f,-0.028f,_e1600.y);
}
let _e1604=local_15;
blend_1=_e1604;
let _e1606=N;
let _e1607=seatNormal;
let _e1608=blend_1;
let _e1612=N;
let _e1613=seatNormal;
N=mix(_e1606,_e1607,vec3((_e1608*smoothstep(-0.45f,0.14f,dot(_e1612,_e1613)))));
}
}
kind=14i;
let _e1620=rgb_1;
if(_e1620.x== -1f){
{
let _e1625=rgb_1;
if(_e1625.y>0f){
{
kind=15i;
let _e1630=actors[actorSlot()].complexion;
let _e1631=rgb_1;
let _e1635=rgb_1;
let _e1640=rgb_1;
let _e1646=rgb_1;
tint=((_e1630*_e1631.y)*vec3f((1f+_e1635.z),(0.98f-(0.31f*_e1640.z)),(0.97f-(0.21f*_e1646.z))));
let _e1652=joint;
if(_e1652==1i){
{
let _e1655=tint;
let _e1663=p_1;
tint=(_e1655*(0.65f+(0.35f*(1f-smoothstep(-0.049f,-0.013f,_e1663.y)))));
let _e1670=tint;
let _e1675=p_1;
let _e1684=p_1;
tint=(_e1670*(1f-((0.16f*smoothstep(0.042f,0.056f,_e1675.z))*(1f-smoothstep(-0.101f,-0.08f,_e1684.y)))));
}
}
else{
let _e1691=joint;
if(_e1691==0i){
let _e1694=tint;
let _e1699=p_1;
tint=(_e1694*(0.65f+(0.24f*smoothstep(0.55f,0.595f,_e1699.y))));
}
else{
let _e1705=joint;
let _e1708=joint;
if((_e1705==2i)||(_e1708==8i)){
let _e1712=tint;
let _e1717=p_1;
tint=(_e1712*(0.72f+(0.28f*smoothstep(0.18f,0.213f,-(_e1717.y)))));
}
else{
let _e1724=joint;
let _e1727=joint;
if((_e1724==5i)||(_e1727==11i)){
let _e1731=tint;
let _e1736=p_1;
tint=(_e1731*(0.74f+(0.26f*smoothstep(0.219f,0.249f,-(_e1736.y)))));
}
else{
let _e1743=joint;
let _e1746=joint;
if((_e1743==6i)||(_e1746==12i)){
let _e1750=tint;
let _e1755=p_1;
tint=(_e1750*(1f-(0.18f*smoothstep(0.155f,0.18f,-(_e1755.y)))));
}
}
}
}
}
}
}
else{
let _e1762=rgb_1;
if(_e1762.z>1f){
{
kind=44i;
let _e1767=actors[actorSlot()].shoe;
tint=_e1767;
}
}
else{
let _e1768=rgb_1;
if(_e1768.z>0f){
{
kind=47i;
let _e1773=actors[actorSlot()].helmet;
tint=_e1773;
}
}
else{
{
kind=17i;
let _e1775=actors[actorSlot()].jersey;
tint=_e1775;
let _e1776=p_1;
let _e1778=p_1;
let _e1780=joint;
if(_e1780==0i){
local_16= -0.195f;
}
else{
local_16=0.26f;
}
let _e1787=local_16;
uv=vec2f(_e1776.x,(_e1778.y+_e1787));
}
}
}
}
}
}
else{
let _e1790=rgb_1;
if(_e1790.x== -2f){
{
kind=33i;
let _e1796=rgb_1;
uv=_e1796.yz;
}
}
else{
let _e1798=rgb_1;
let _e1803=rgb_1;
if((_e1798.x== -3f)||(_e1803.x== -5f)){
{
let _e1809=actors[actorSlot()].hairColor;
let _e1810=actors[actorSlot()].complexion;
let _e1811=rgb_1;
let _e1816=actors[actorSlot()].fit;
if((_e1811.x== -3f)&&(_e1816.z==1f)){
local_17=0.45f;
}
else{
local_17=0.05f;
}
let _e1824=local_17;
tint=mix(_e1809,_e1810,vec3(_e1824));
let _e1827=p_1;
let _e1830=p_1;
let _e1834=p_1;
uv=vec2f((_e1827.x+(0.39f*_e1830.z)),_e1834.y);
kind=64i;
}
}
else{
let _e1838=rgb_1;
if(_e1838.x== -4f){
{
kind=42i;
let _e1844=actors[actorSlot()].shades;
tint=_e1844;
}
}
}
}
}
let _e1845=actors[actorSlot()].trim;
let _e1849=rgb_1;
let _e1854=rgb_1;
let _e1859=joint;
if((((_e1845.w>0f)&&(_e1849.x==1f))&&(_e1854.z==1f))&&(_e1859!=1i)){
let _e1863=actors[actorSlot()].trim;
tint=_e1863.xyz;
}
let _e1865=leg;
let _e1866=arm;
let _e1868=pos_2;
let _e1870=N;
if((_e1865||_e1866)&&((_e1868.x*_e1870.x)<0f)){
{
let _e1876=leg;
if _e1876{
let _e1880=pos_2;
local_18=(1f-smoothstep(0.025f,0.091f,abs(_e1880.x)));
}
else{
let _e1887=pos_2;
local_18=smoothstep(0.88f,1.23f,_e1887.y);
}
let _e1891=local_18;
occluded=_e1891;
let _e1893=tint;
let _e1896=occluded;
tint=(_e1893*(1f-(0.23f*_e1896)));
}
}
let _e1900=kind;
if(_e1900==17i){
{
let _e1903=pos_2;
let _e1906=actors[actorSlot()].bones[0];
let _e1907=pos_2;
pit=(_e1903-(_e1906*vec4f((sign(_e1907.x)*0.144f),0.41f,0.003f,1f)).xyz);
let _e1923=pit;
let _e1924=pit;
underarm=(1f-smoothstep(0.0006f,0.012f,dot(_e1923,_e1924)));
let _e1929=tint;
let _e1932=underarm;
tint=(_e1929*(1f-(0.29f*_e1932)));
}
}
}
}
}
}
else{
let _e1936=draw.actor;
if(_e1936==1i){
{
let _e1939=kind;
part=_e1939;
let _e1941=rgb_1;
if(_e1941.x<0f){
local_20=46i;
}
else{
let _e1946=rgb_1;
let _e1950=rgb_1;
if((_e1946.x>0.55f)&&(_e1950.x<0.59f)){
local_19=43i;
}
else{
local_19=44i;
}
let _e1958=local_19;
local_20=_e1958;
}
let _e1960=local_20;
kind=_e1960;
let _e1961=rgb_1;
if(_e1961.x<0f){
let _e1965=actors[actorSlot()].paint;
tint=_e1965;
}
let _e1966=part;
if(_e1966==35i){
{
let _e1969=actors[actorSlot()].drive;
let _e1971=actors[actorSlot()].drive;
let _e1973=actors[actorSlot()].drive;
let _e1976=actors[actorSlot()].drive;
crank=mat2x2f(vec2f(_e1969.x,_e1971.y),vec2f(-(_e1973.y),_e1976.x));
let _e1982=p_1;
section=(_e1982.yz-vec2f(0.277f,0f));
let _e1989=st_1;
if(_e1989.x>0f){
let _e1994=section;
let _e1996=actors[actorSlot()].bikeSet;
section.y=(_e1994.y*_e1996.x);
}
else{
let _e1999=section;
let _e2001=actors[actorSlot()].bikeSet;
let _e2007=section;
section=(_e1999*(1f+((_e2001.y-1f)*smoothstep(0.019f,0.044f,length(_e2007)))));
}
let _e2013=pos_2;
let _e2015=crank;
let _e2016=section;
let _e2021=((_e2015*_e2016)+vec2f(0.277f,0f));
pos_2.y=_e2021.x;
pos_2.z=_e2021.y;
let _e2026=N;
let _e2028=crank;
let _e2029=N;
let _e2031=(_e2028*_e2029.yz);
N.y=_e2031.x;
N.z=_e2031.y;
}
}
else{
let _e2036=part;
let _e2039=part;
if((_e2036==8i)||(_e2039==55i)){
{
let _e2043=part;
let _e2046=actors[actorSlot()].equipment;
let _e2050=actors[actorSlot()].equipment;
let _e2055=global.castShadow;
if((_e2043==55i)&&(((_e2046.y==0f)||(_e2050.y==5f))||(_e2055==1i))){
{
gl_Position=vec4f(0f,0f,2f,1f);
return;
}
}
let _e2066=st_1;
axle=vec2f(0.342f,_e2066.x);
let _e2070=pos_2;
let _e2072=axle;
radius=length((_e2070.yz-_e2072));
let _e2076=actors[actorSlot()].equipment;
if(_e2076.y==4f){
local_23=0.282f;
}
else{
let _e2081=actors[actorSlot()].equipment;
if(_e2081.y==3f){
local_22=0.259f;
}
else{
let _e2086=actors[actorSlot()].equipment;
if(_e2086.y==5f){
local_21=0.297f;
}
else{
local_21=0.267f;
}
let _e2093=local_21;
local_22=_e2093;
}
let _e2095=local_22;
local_23=_e2095;
}
let _e2097=local_23;
inner=_e2097;
let _e2099=actors[actorSlot()].equipment;
let _e2103=st_1;
if((_e2099.y==2f)&&(_e2103.x<0f)){
local_25=0.94f;
}
else{
let _e2109=actors[actorSlot()].equipment;
if(_e2109.y==0f){
local_24=0f;
}
else{
let _e2115=inner;
local_24=(1f-(_e2115/0.293f));
}
let _e2120=local_24;
local_25=_e2120;
}
let _e2122=local_25;
sink=_e2122;
let _e2124=st_1;
if(_e2124.y>0f){
let _e2128=pos_2;
let _e2130=axle;
let _e2131=pos_2;
let _e2133=axle;
let _e2136=sink;
let _e2137=st_1;
let _e2142=(_e2130+((_e2131.yz-_e2133)*(1f-(_e2136*_e2137.y))));
pos_2.y=_e2142.x;
pos_2.z=_e2142.y;
}
let _e2147=st_1;
let _e2151=actors[actorSlot()].equipment;
if((_e2147.y>0f)&&(_e2151.y==3f)){
tint=vec3f(0.99f,0.68f,0.106f);
}
let _e2160=part;
if(_e2160==55i){
{
let _e2164=inner;
mid=(0.5f*(_e2164+0.323f));
let _e2171=inner;
tall=(0.4f*(0.323f-_e2171));
let _e2175=pos_2;
let _e2177=axle;
let _e2178=pos_2;
let _e2180=axle;
let _e2182=radius;
let _e2187=mid;
let _e2188=radius;
let _e2193=tall;
let _e2197=(_e2177+(((_e2178.yz-_e2180)/vec2(max(_e2182,0.001f)))*(_e2187+(((_e2188-0.287f)/0.041f)*_e2193))));
pos_2.y=_e2197.x;
pos_2.z=_e2197.y;
let _e2202=actors[actorSlot()].accessory;
if(_e2202.x==1f){
tint=vec3f(0.15f,0.16f,0.185f);
}
let _e2210=actors[actorSlot()].accessory;
if(_e2210.x==2f){
tint=vec3f(0.86f,0.64f,0.27f);
}
}
}
else{
{
let _e2218=actors[actorSlot()].equipment;
let _e2222=radius;
let _e2226=radius;
let _e2230=rgb_1;
let _e2235=rgb_1;
if(((((_e2218.y==5f)&&(_e2222>0.285f))&&(_e2226<0.328f))&&(_e2230.x>0.03f))&&(_e2235.x<0.06f)){
{
tint=vec3f(0.69f,0.71f,0.74f);
kind=43i;
}
}
let _e2245=rgb_1;
let _e2249=rgb_1;
let _e2254=actors[actorSlot()].equipment;
if(((_e2245.x>0.063f)&&(_e2249.x<0.065f))&&(_e2254.y==5f)){
{
tint=vec3f(0.62f,0.65f,0.69f);
kind=43i;
}
}
let _e2264=rgb_1;
let _e2268=rgb_1;
let _e2273=actors[actorSlot()].accessory;
if(((_e2264.x>0.11f)&&(_e2268.x<0.116f))&&(_e2273.y>0f)){
let _e2278=actors[actorSlot()].accessory;
if(_e2278.y==1f){
local_26=vec3f(0.62f,0.43f,0.24f);
}
else{
local_26=vec3f(0.84f,0.77f,0.6f);
}
let _e2291=local_26;
tint=_e2291;
}
}
}
let _e2292=radius;
if(_e2292>0.327f){
{
let _e2296=pos_2;
let _e2299=actors[actorSlot()].bikeSet;
let _e2305=radius;
pos_2.x=(_e2296.x*(1f+((_e2299.z/0.028f)*smoothstep(0.327f,0.333f,_e2305))));
let _e2310=pos_2;
let _e2312=pos_2;
let _e2314=pos_2;
let _e2316=axle;
let _e2318=actors[actorSlot()].bikeSet;
let _e2322=radius;
let _e2325=radius;
let _e2328=(_e2312.yz+((_e2314.yz-_e2316)*((_e2318.z*smoothstep(0.327f,0.345f,_e2322))/_e2325)));
pos_2.y=_e2328.x;
pos_2.z=_e2328.y;
}
}
let _e2333=actors[actorSlot()].spin;
let _e2335=actors[actorSlot()].spin;
let _e2337=actors[actorSlot()].spin;
let _e2340=actors[actorSlot()].spin;
rolling=mat2x2f(vec2f(_e2333.x,_e2335.y),vec2f(-(_e2337.y),_e2340.x));
let _e2346=pos_2;
let _e2348=axle;
let _e2349=rolling;
let _e2350=pos_2;
let _e2352=axle;
let _e2355=(_e2348+(_e2349*(_e2350.yz-_e2352)));
pos_2.y=_e2355.x;
pos_2.z=_e2355.y;
let _e2360=N;
let _e2362=rolling;
let _e2363=N;
let _e2365=(_e2362*_e2363.yz);
N.y=_e2365.x;
N.z=_e2365.y;
let _e2370=radius;
let _e2371=radius;
if(_e2371<0.001f){
local_27=0f;
}
else{
let _e2375=p_1;
let _e2377=axle;
let _e2380=p_1;
let _e2382=axle;
local_27=atan2((_e2375.z-_e2377.y),(_e2380.y-_e2382.x));
}
let _e2387=local_27;
uv=vec2f(_e2370,_e2387);
let _e2389=rgb_1;
if(_e2389.x<0.03f){
{
kind=45i;
let _e2395=actors[actorSlot()].bikeSet;
let _e2398=pos_2;
pos_2.y=max(-(_e2395.z),_e2398.y);
let _e2402=pos_2;
let _e2409=pos_2;
let _e2411=actors[actorSlot()].bikeSet;
pos_2.x=(_e2402.x*(1f+(0.12f*(1f-smoothstep(0f,0.016f,(_e2409.y+_e2411.z))))));
}
}
let _e2419=st_1;
if(_e2419.x>0f){
{
let _e2423=actors[actorSlot()].steer;
let _e2425=actors[actorSlot()].steer;
let _e2428=actors[actorSlot()].steer;
let _e2430=actors[actorSlot()].steer;
steering=mat2x2f(vec2f(_e2423.x,-(_e2425.y)),vec2f(_e2428.y,_e2430.x));
let _e2436=pos_2;
let _e2438=steering;
let _e2439=pos_2;
let _e2442=st_1;
let _e2448=st_1;
let _e2451=((_e2438*(_e2439.xz-vec2f(0f,_e2442.x)))+vec2f(0f,_e2448.x));
pos_2.x=_e2451.x;
pos_2.z=_e2451.y;
let _e2456=N;
let _e2458=steering;
let _e2459=N;
let _e2461=(_e2458*_e2459.xz);
N.x=_e2461.x;
N.z=_e2461.y;
}
}
}
}
else{
let _e2466=part;
let _e2469=part;
let _e2473=part;
if(((_e2466==36i)||(_e2469==37i))||(_e2473==38i)){
{
let _e2477=part;
if(_e2477==37i){
{
kind=43i;
let _e2481=p_1;
k=i32(clamp(floor((((_e2481.x-0.025f)/0.0033f)+0.5f)),0f,11f));
let _e2495=actors[actorSlot()].freehub;
let _e2497=actors[actorSlot()].freehub;
let _e2499=actors[actorSlot()].freehub;
let _e2502=actors[actorSlot()].freehub;
cassette=mat2x2f(vec2f(_e2495.x,_e2497.y),vec2f(-(_e2499.y),_e2502.x));
let _e2508=pos_2;
let _e2510=cassette;
let _e2511=pos_2;
let _e2519=k;
let _e2522=k;
let _e2527=actors[actorSlot()].cogs[(_e2522/4i)][(_e2519%4i)];
let _e2530=k;
let _e2540=(((_e2510*(_e2511.yz-vec2f(0.342f,-0.428f)))*(_e2527/(34f-(2f*f32(_e2530)))))+vec2f(0.342f,-0.428f));
pos_2.y=_e2540.x;
pos_2.z=_e2540.y;
let _e2545=N;
let _e2547=cassette;
let _e2548=N;
let _e2550=(_e2547*_e2548.yz);
N.y=_e2550.x;
N.z=_e2550.y;
}
}
else{
let _e2555=part;
if(_e2555==36i){
{
kind=36i;
let _e2559=st_1;
k_1=(i32(_e2559.x)%4i);
let _e2566=k_1;
let _e2569=actors[actorSlot()].chain[(4i+_e2566)];
arc=_e2569;
let _e2571=arc;
let _e2573=arc;
let _e2575=st_1;
angle=(_e2571.x+(_e2573.y*_e2575.y));
let _e2580=angle;
let _e2582=angle;
normal=vec2f(cos(_e2580),sin(_e2582));
let _e2586=k_1;
let _e2588=actors[actorSlot()].chain[_e2586];
let _e2590=p_1;
let _e2592=normal;
let _e2593=k_1;
let _e2595=actors[actorSlot()].chain[_e2593];
let _e2597=p_1;
let _e2600=(_e2592*(_e2595.w+_e2597.y));
pos_2=(_e2588.xyz+vec3f(_e2590.x,_e2600.x,_e2600.y));
let _e2605=n_1;
let _e2607=n_1;
let _e2609=normal;
let _e2610=(_e2607.y*_e2609);
N=vec3f(_e2605.x,_e2610.x,_e2610.y);
let _e2614=arc;
let _e2616=arc;
let _e2618=st_1;
let _e2621=k_1;
let _e2623=actors[actorSlot()].chain[_e2621];
run=(_e2614.z+((_e2616.y*_e2618.y)*_e2623.w));
let _e2628=st_1;
if(_e2628.x==4f){
let _e2634=actors[actorSlot()].chain[7];
let _e2638=actors[actorSlot()].chain[7];
let _e2642=actors[actorSlot()].chain[3];
let _e2648=actors[actorSlot()].chain[7];
run=((_e2634.z+(_e2638.y*_e2642.w))+_e2648.w);
}
let _e2652=run;
let _e2655=actors[actorSlot()].drive;
uv.x=((_e2652/0.0127f)-_e2655.z);
}
}
else{
{
let _e2660=actors[actorSlot()].chain[1];
let _e2664=actors[actorSlot()].chain[2];
axis_1=(_e2660.yz-_e2664.yz);
let _e2668=axis_1;
let _e2674=axis_1;
rot=(vec2f(dot(_e2668,vec2f(-0.065f,0.066f)),dot(_e2674,vec2f(-0.066f,-0.065f)))/vec2(0.008581f));
let _e2686=rot;
let _e2688=rot;
let _e2690=rot;
let _e2693=rot;
swing=mat2x2f(vec2f(_e2686.x,_e2688.y),vec2f(-(_e2690.y),_e2693.x));
let _e2702=p_1;
weight=(1f-smoothstep(0.041f,0.056f,_e2702.x));
let _e2708=pos_2;
let _e2712=actors[actorSlot()].chain[2];
let _e2716=weight;
pos_2.x=(_e2708.x+((_e2712.x-0.025f)*_e2716));
let _e2719=pos_2;
let _e2721=p_1;
let _e2725=actors[actorSlot()].chain[2];
let _e2727=swing;
let _e2728=p_1;
let _e2737=weight;
let _e2739=mix(_e2721.yz,(_e2725.yz+(_e2727*(_e2728.yz-vec2f(0.257f,-0.465f)))),vec2(_e2737));
pos_2.y=_e2739.x;
pos_2.z=_e2739.y;
let _e2744=N;
let _e2746=N;
let _e2748=swing;
let _e2749=N;
let _e2752=weight;
let _e2754=mix(_e2746.yz,(_e2748*_e2749.yz),vec2(_e2752));
N.y=_e2754.x;
N.z=_e2754.y;
}
}
}
}
}
else{
let _e2759=part;
if(_e2759==39i){
{
let _e2764=actors[actorSlot()].bones[14];
let _e2765=p_1;
pos_2=(_e2764*vec4f(_e2765.x,_e2765.y,_e2765.z,1f)).xyz;
let _e2775=actors[actorSlot()].bones[14];
let _e2785=N;
N=(mat3x3f(_e2775[0].xyz,_e2775[1].xyz,_e2775[2].xyz)*_e2785);
}
}
else{
let _e2787=part;
let _e2790=part;
if((_e2787==50i)||(_e2790==58i)){
{
let _e2794=part;
if(_e2794==58i){
{
kind=58i;
let _e2798=p_1;
uv=_e2798.xz;
}
}
let _e2801=pos_2;
let _e2804=actors[actorSlot()].bikeSet;
let _e2807=actors[actorSlot()].cockpit;
let _e2811=p_1;
pos_2.y=(_e2801.y+mix((0.006f*_e2804.w),_e2807.x,smoothstep(0.78f,0.894f,_e2811.y)));
}
}
else{
let _e2816=part;
let _e2819=part;
let _e2823=part;
let _e2827=part;
let _e2831=part;
if(((((_e2816==51i)||(_e2819==52i))||(_e2823==56i))||(_e2827==57i))||(_e2831==59i)){
{
let _e2835=part;
let _e2838=actors[actorSlot()].equipment;
if((_e2835==52i)&&(_e2838.x!=3f)){
{
gl_Position=vec4f(0f,0f,2f,1f);
return;
}
}
let _e2848=part;
let _e2851=part;
if((_e2848!=52i)&&(_e2851!=59i)){
let _e2856=pos_2;
let _e2858=actors[actorSlot()].cockpit;
pos_2.x=(_e2856.x*_e2858.z);
}
let _e2861=part;
let _e2864=st_1;
if((_e2861==51i)&&(_e2864.x<0f)){
{
let _e2870=actors[actorSlot()].brakes;
angle_1=(0.17f*_e2870.x);
let _e2874=angle_1;
let _e2876=angle_1;
let _e2878=angle_1;
let _e2881=angle_1;
squeeze=mat2x2f(vec2f(cos(_e2874),sin(_e2876)),vec2f(-(sin(_e2878)),cos(_e2881)));
let _e2887=pos_2;
let _e2889=squeeze;
let _e2890=p_1;
let _e2900=((_e2889*(_e2890.yz-vec2f(0.884f,0.647f)))+vec2f(0.884f,0.647f));
pos_2.y=_e2900.x;
pos_2.z=_e2900.y;
let _e2905=N;
let _e2907=squeeze;
let _e2908=N;
let _e2910=(_e2907*_e2908.yz);
N.y=_e2910.x;
N.z=_e2910.y;
}
}
let _e2915=part;
let _e2918=part;
if((_e2915==56i)||(_e2918==57i)){
{
let _e2922=part;
kind=_e2922;
let _e2923=part;
let _e2926=rgb_1;
if((_e2923==56i)&&(_e2926.x>0.1f)){
let _e2931=actors[actorSlot()].accessory;
if(_e2931.z==1f){
local_29=vec3f(0.86f,0.85f,0.82f);
}
else{
let _e2939=actors[actorSlot()].accessory;
if(_e2939.z==2f){
let _e2943=actors[actorSlot()].paint;
local_28=_e2943;
}
else{
let _e2944=tint;
local_28=_e2944;
}
let _e2946=local_28;
local_29=_e2946;
}
let _e2948=local_29;
tint=_e2948;
}
let _e2950=part;
if(_e2950==57i){
let _e2953=p_1;
let _e2957=p_1;
local_30=((_e2953.z*246f)+(_e2957.y*102f));
}
else{
let _e2962=st_1;
local_30=_e2962.x;
}
let _e2965=local_30;
uv.x=_e2965;
}
}
let _e2966=part;
if(_e2966==59i){
{
let _e2970=pos_2;
let _e2973=actors[actorSlot()].bikeSet;
let _e2976=actors[actorSlot()].cockpit;
let _e2978=p_1;
pos_2.y=(_e2970.y+mix((0.006f*_e2973.w),_e2976.w,clamp(((_e2978.y-0.815f)/0.046f),0f,1f)));
let _e2990=pos_2;
let _e2993=actors[actorSlot()].bikeSet;
pos_2.z=(_e2990.z+(0.003f*_e2993.w));
}
}
else{
{
let _e2998=pos_2;
let _e3001=actors[actorSlot()].bikeSet;
let _e3004=actors[actorSlot()].cockpit;
let _e3008=p_1;
pos_2.z=(_e2998.z+mix((0.003f*_e3001.w),_e3004.y,smoothstep(0.416f,0.493f,_e3008.z)));
let _e3014=pos_2;
let _e3016=actors[actorSlot()].cockpit;
let _e3020=p_1;
let _e3025=p_1;
pos_2.y=(_e3014.y+(_e3016.w*max(smoothstep(0.43f,0.49f,_e3020.z),smoothstep(0.79f,0.86f,_e3025.y))));
}
}
let _e3031=actors[actorSlot()].steer;
let _e3033=actors[actorSlot()].steer;
let _e3036=actors[actorSlot()].steer;
let _e3038=actors[actorSlot()].steer;
steering_1=mat2x2f(vec2f(_e3031.x,-(_e3033.y)),vec2f(_e3036.y,_e3038.x));
let _e3044=pos_2;
let _e3046=steering_1;
let _e3047=pos_2;
let _e3057=((_e3046*(_e3047.xz-vec2f(0f,0.42f)))+vec2f(0f,0.42f));
pos_2.x=_e3057.x;
pos_2.z=_e3057.y;
let _e3062=N;
let _e3064=steering_1;
let _e3065=N;
let _e3067=(_e3064*_e3065.xz);
N.x=_e3067.x;
N.z=_e3067.y;
}
}
else{
let _e3072=part;
let _e3075=part;
if((_e3072==53i)||(_e3075==54i)){
{
let _e3079=part;
if(_e3079==54i){
{
let _e3082=global.castShadow;
if(_e3082==1i){
{
gl_Position=vec4f(0f,0f,2f,1f);
return;
}
}
kind=46i;
uv.y=1f;
let _e3093=actors[actorSlot()].paint;
let _e3097=actors[actorSlot()].paint;
let _e3102=actors[actorSlot()].paint;
if(((_e3093.y>0.7f)&&(_e3097.z>0.62f))&&(_e3102.x<0.51f)){
local_32=vec3f(1f,0.073f,0.52f);
}
else{
let _e3111=actors[actorSlot()].paint;
if(dot(_e3111,vec3f(0.25f,0.65f,0.1f))>0.68f){
local_31=vec3f(0.035f,0.064f,0.097f);
}
else{
local_31=vec3f(0.97f,0.99f,1f);
}
let _e3128=local_31;
local_32=_e3128;
}
let _e3130=local_32;
tint=_e3130;
let _e3131=actors[actorSlot()].accessory;
if(_e3131.x==1f){
let _e3135=actors[actorSlot()].paint;
tint=((_e3135*0.62f)+vec3f(0.055f,0.058f,0.066f));
}
let _e3143=actors[actorSlot()].accessory;
if(_e3143.x==2f){
tint=vec3f(0.86f,0.64f,0.27f);
}
}
}
let _e3151=actors[actorSlot()].equipment;
if(_e3151.x==3f){
local_36=1.51f;
}
else{
let _e3156=actors[actorSlot()].equipment;
if(_e3156.x==1f){
local_35=1.35f;
}
else{
let _e3161=actors[actorSlot()].equipment;
if(_e3161.x==2f){
local_34=0.72f;
}
else{
let _e3166=actors[actorSlot()].equipment;
if(_e3166.x==6f){
local_33=1.12f;
}
else{
local_33=1f;
}
let _e3173=local_33;
local_34=_e3173;
}
let _e3175=local_34;
local_35=_e3175;
}
let _e3177=local_35;
local_36=_e3177;
}
let _e3179=local_36;
profile=_e3179;
let _e3181=pos_2;
let _e3183=st_1;
let _e3185=profile;
let _e3186=p_1;
let _e3188=st_1;
let _e3192=(_e3183.xy+(_e3185*(_e3186.yz-_e3188.xy)));
pos_2.y=_e3192.x;
pos_2.z=_e3192.y;
}
}
}
}
}
}
}
}
let _e3197=part;
let _e3200=part;
let _e3204=part;
let _e3207=p_1;
if(((_e3197==53i)||(_e3200==54i))||((_e3204==0i)&&(_e3207.z< -0.11f))){
{
let _e3216=p_1;
head=smoothstep(0.1f,0.37f,_e3216.z);
let _e3220=p_1;
let _e3223=p_1;
deck=(_e3220.y-(0.354f*(_e3223.z-0.449f)));
let _e3232=p_1;
let _e3237=deck;
let _e3239=head;
stack=mix(smoothstep(0.51f,0.767f,_e3232.y),smoothstep(0.708f,0.794f,_e3237),_e3239);
let _e3242=pos_2;
let _e3244=pos_2;
let _e3246=actors[actorSlot()].bikeSet;
let _e3248=stack;
let _e3252=head;
let _e3256=(_e3244.yz+((_e3246.w*_e3248)*vec2f(0.006f,(0.003f*_e3252))));
pos_2.y=_e3256.x;
pos_2.z=_e3256.y;
}
}
let _e3261=part;
let _e3264=part;
let _e3268=actors[actorSlot()].bikeSet;
if(((_e3261==53i)||(_e3264==60i))&&(_e3268.z>0f)){
{
let _e3273=pos_2;
let _e3276=pos_2;
if(_e3276.z>0f){
local_37=0.582f;
}
else{
local_37= -0.428f;
}
let _e3284=local_37;
radial=(_e3273.yz-vec2f(0.342f,_e3284));
let _e3288=radial;
radius_1=length(_e3288);
let _e3293=radius_1;
let _e3298=radius_1;
arch=(smoothstep(0.26f,0.326f,_e3293)*(1f-smoothstep(0.351f,0.416f,_e3298)));
let _e3304=pos_2;
let _e3306=pos_2;
let _e3314=arch;
let _e3316=actors[actorSlot()].bikeSet;
pos_2.x=(_e3304.x+(((clamp((_e3306.x/0.015f),-1f,1f)*_e3314)*_e3316.z)*0.5f));
let _e3322=pos_2;
let _e3324=pos_2;
let _e3326=radial;
let _e3327=arch;
let _e3328=actors[actorSlot()].bikeSet;
let _e3332=radius_1;
let _e3336=(_e3324.yz+(_e3326*((_e3327*_e3328.z)/max(0.001f,_e3332))));
pos_2.y=_e3336.x;
pos_2.z=_e3336.y;
}
}
}
}
else{
kind=8i;
}
}
let _e3342=draw.actor;
let _e3345=draw.actor;
if((_e3342==1i)||(_e3345==2i)){
let _e3350=pos_2;
let _e3352=actors[actorSlot()].bikeSet;
pos_2.y=(_e3350.y+_e3352.z);
}
let _e3355=draw.actor;
let _e3358=draw.actor;
let _e3361=st_1;
let _e3369=st_1;
if((_e3355==2i)||(((_e3358==1i)&&(i32((_e3361.z+0.5f))!=8i))&&(i32((_e3369.z+0.5f))!=55i))){
{
let _e3378=actors[actorSlot()].chassis;
let _e3380=actors[actorSlot()].chassis;
let _e3385=pos_2;
flex=mix(_e3378.x,_e3380.y,smoothstep(-0.428f,0.582f,_e3385.z));
let _e3391=pos_2;
let _e3393=flex;
let _e3396=pos_2;
let _e3400=draw.actor;
if(_e3400==2i){
let _e3407=pos_2;
local_38=(1f-(0.52f*smoothstep(1f,1.4f,_e3407.y)));
}
else{
local_38=1f;
}
let _e3414=local_38;
pos_2.y=(_e3391.y+((_e3393*smoothstep(0.34f,0.83f,_e3396.y))*_e3414));
}
}
let _e3417=pos_2;
localPos=_e3417;
let _e3418=actors[actorSlot()].origin;
let _e3419=actors[actorSlot()].basis;
let _e3420=pos_2;
point=(_e3418+(_e3419*_e3420));
let _e3423=actors[actorSlot()].basis;
let _e3424=N;
N=(_e3423*_e3424);
let _e3426=global.castShadow;
if(_e3426==1i){
{
let _e3429=global.light;
let _e3433=global.light;
let _e3437=global.light;
ray_1=vec3f(-(_e3429.x),-(max(0.222f,_e3433.y)),-(_e3437.z));
let _e3442=point;
let _e3443=ray_1;
let _e3444=actors[actorSlot()].origin;
let _e3445=point;
let _e3447=actors[actorSlot()].roadNormal;
let _e3453=ray_1;
let _e3454=actors[actorSlot()].roadNormal;
point=(_e3442+(_e3443*((dot((_e3444-_e3445),_e3447)+0.009f)/min(-0.11f,dot(_e3453,_e3454)))));
kind=7i;
uv=vec2(0f);
tint=vec3(0.57f);
}
}
}
}
}
}
}
let _e3465=kind;
if(_e3465==1i){
{
let _e3468=global.eye;
let _e3469=global.forward;
let _e3471=global.right;
let _e3472=p_1;
let _e3475=global.lens;
let _e3480=global.up;
let _e3481=p_1;
let _e3484=global.lens;
point=(((_e3468+_e3469)+((_e3471*_e3472.x)/vec3(_e3475.x)))+((_e3480*_e3481.y)/vec3(_e3484.y)));
let _e3489=p_1;
let _e3490=_e3489.xy;
gl_Position=vec4f(_e3490.x,_e3490.y,1f,1f);
return;
}
}
let _e3496=kind;
let _e3499=kind;
if((_e3496==6i)||(_e3499==9i)){
{
let _e3504=global.time;
let _e3507=p_1;
let _e3512=p_1;
ripple_1=sin((((3f*_e3504)+(0.7f*_e3507.x))+(0.33f*_e3512.z)));
let _e3518=kind;
if(_e3518==6i){
{
let _e3523=p_1;
let _e3525=global.downwind;
let _e3529=gust((_e3523.xz+(_e3525*1.3f)));
let _e3533=ripple_1;
pressure=((0.235f+(0.14f*_e3529))+(0.033f*_e3533));
let _e3537=point;
let _e3539=point;
let _e3541=global.right;
let _e3544=n_1;
let _e3547=global.downwind;
let _e3548=pressure;
let _e3550=global.weather;
let _e3553=n_1;
let _e3557=(_e3539.xz+((normalize(_e3541.xz)*_e3544.x)+(((_e3547*_e3548)*_e3550.w)*_e3553.y)));
point.x=_e3557.x;
point.z=_e3557.y;
}
}
else{
{
let _e3562=global.ranges;
if(_e3562.x>0f){
{
let _e3566=global.ranges;
let _e3570=global.ranges;
let _e3572=p_1;
let _e3574=global.eye;
fade=smoothstep((_e3566.x*0.64f),_e3570.x,distance(_e3572.xz,_e3574.xz));
let _e3580=point;
let _e3582=fade;
let _e3583=uv;
let _e3585=uv;
point.y=(_e3580.y-(_e3582*((_e3583.x*_e3585.y)+0.19f)));
}
}
let _e3592=p_1;
let _e3594=gust(_e3592.xz);
push=_e3594;
let _e3596=global.weather;
let _e3598=uv;
let _e3603=push;
let _e3607=ripple_1;
let _e3611=uv;
bend_1=(((_e3596.w*_e3598.y)*((0.134f+(0.095f*_e3603))+(0.022f*_e3607)))*clamp((_e3611.x*2.4f),0.48f,1.32f));
let _e3620=point;
let _e3622=point;
let _e3624=global.downwind;
let _e3625=bend_1;
let _e3627=(_e3622.xz+(_e3624*_e3625));
point.x=_e3627.x;
point.z=_e3627.y;
let _e3633=point;
let _e3636=bend_1;
let _e3638=bend_1;
point.y=(_e3633.y-((0.86f*_e3636)*_e3638));
let _e3641=N;
let _e3643=N;
let _e3645=global.downwind;
let _e3646=bend_1;
let _e3650=(_e3643.xz-((_e3645*_e3646)*1.7f));
N.x=_e3650.x;
N.z=_e3650.y;
let _e3655=tint;
let _e3658=push;
let _e3660=global.weather;
let _e3663=uv;
tint=(_e3655*(1f+(((0.17f*_e3658)*_e3660.w)*_e3663.y)));
}
}
}
}
let _e3668=kind;
let _e3671=uv;
if((_e3668==28i)&&(_e3671.x>=0f)){
{
let _e3676=global.downwind;
let _e3679=global.downwind;
along=vec3f(_e3676.x,0f,_e3679.y);
let _e3683=along;
let _e3687=along;
side_2=vec3f(-(_e3683.z),0f,_e3687.x);
let _e3691=uv;
t_1=_e3691.x;
let _e3695=global.weather;
slack_1=(1f-_e3695.w);
let _e3699=slack_1;
let _e3702=t_1;
angle_2=(_e3699*(1.24f+(0.156f*_e3702)));
let _e3707=slack_1;
let _e3710=t_1;
pitch=(_e3707*(1.24f+(0.312f*_e3710)));
let _e3715=side_2;
let _e3716=n_1;
let _e3719=along;
let _e3720=pitch;
let _e3724=pitch;
let _e3729=n_1;
radial_1=((_e3715*_e3716.x)+(((_e3719*sin(_e3720))+vec3f(0f,cos(_e3724),0f))*_e3729.y));
let _e3735=global.time;
let _e3738=t_1;
let _e3742=p_1;
let _e3747=p_1;
wave=((((7f*_e3735)-(10f*_e3738))+(0.3f*_e3742.x))+(0.17f*_e3747.z));
let _e3752=global.weather;
let _e3754=t_1;
let _e3756=t_1;
ripple_2=((_e3752.w*_e3754)*_e3756);
let _e3759=point;
let _e3760=along;
let _e3763=t_1;
let _e3765=angle_2;
let _e3770=radial_1;
let _e3771=uv;
point=(_e3759+((_e3760*(0.72f+((2.76f*_e3763)*cos(_e3765))))+(_e3770*_e3771.y)));
let _e3777=point;
let _e3781=t_1;
let _e3783=angle_2;
let _e3787=ripple_2;
let _e3789=wave;
point.y=(_e3777.y+(((-2.76f*_e3781)*sin(_e3783))+((0.055f*_e3787)*cos(_e3789))));
let _e3794=point;
let _e3795=side_2;
let _e3798=ripple_2;
let _e3800=wave;
point=(_e3794+(((_e3795*0.112f)*_e3798)*sin(_e3800)));
let _e3804=radial_1;
N=_e3804;
}
}
let _e3805=kind;
if(_e3805==30i){
{
let _e3808=global.time;
let _e3809=global.weather;
spinAngle=((_e3808*_e3809.w)*0.83f);
let _e3815=spinAngle;
let _e3817=spinAngle;
let _e3820=spinAngle;
let _e3822=spinAngle;
let _e3827=uv;
blade=(mat2x2f(vec2f(cos(_e3815),-(sin(_e3817))),vec2f(sin(_e3820),cos(_e3822)))*_e3827);
let _e3830=point;
let _e3832=point;
let _e3834=n_1;
let _e3836=blade;
let _e3839=(_e3832.xz+(_e3834.xz*_e3836.x));
point.x=_e3839.x;
point.z=_e3839.y;
let _e3845=point;
let _e3847=blade;
point.y=(_e3845.y+_e3847.y);
let _e3850=n_1;
let _e3854=n_1;
N=vec3f(-(_e3850.z),0f,_e3854.x);
}
}
let _e3857=kind;
if(_e3857==21i){
{
let _e3860=point;
let _e3862=point;
let _e3865=global.time;
let _e3867=uv;
let _e3872=global.time;
let _e3874=uv;
let _e3881=uv;
let _e3884=(_e3862.xz+((vec2f(sin(((5f*_e3865)+_e3867.x)),cos(((5f*_e3872)+_e3874.x)))*0.21f)*_e3881.y));
point.x=_e3884.x;
point.z=_e3884.y;
let _e3890=point;
let _e3894=global.time;
let _e3896=uv;
let _e3901=uv;
point.y=(_e3890.y+((0.075f*sin(((10f*_e3894)+_e3896.x)))*_e3901.y));
}
}
let _e3905=kind;
if(_e3905==22i){
{
let _e3908=global.time;
if(_e3908>0f){
let _e3914=global.eye;
let _e3915=p_1;
local_39=(1f-smoothstep(15f,37f,distance(_e3914,_e3915)));
}
else{
local_39=0f;
}
let _e3921=local_39;
alert=_e3921;
let _e3924=point;
let _e3926=uv;
let _e3931=global.time;
let _e3934=uv;
let _e3943=alert;
point.y=(_e3924.y-(_e3926.y*mix((0.23f*(0.5f+(0.5f*sin(((_e3931*1.41f)+_e3934.x))))),-0.076f,_e3943)));
}
}
let _e3947=kind;
if(_e3947==62i){
{
let _e3950=uv;
phase=floor(((_e3950.x+3.14159f)/6.2831855f));
let _e3960=global.transport;
let _e3962=phase;
walk=(4.4f*sin(((0.2617994f*_e3960)+(_e3962*1.41f))));
let _e3969=walk;
gait=(_e3969*4.83f);
let _e3973=uv;
let _e3977=gait;
stroke=((_e3973.y*0.31f)*cos(_e3977));
let _e3981=point;
let _e3983=point;
let _e3985=uv;
let _e3988=uv;
let _e3992=walk;
let _e3993=stroke;
let _e3996=(_e3983.xz+(vec2f(cos(_e3985.x),sin(_e3988.x))*(_e3992+_e3993)));
point.x=_e3996.x;
point.z=_e3996.y;
let _e4002=point;
let _e4004=st_1;
let _e4008=walk;
let _e4009=stroke;
let _e4013=gait;
let _e4016=gait;
let _e4022=uv;
let _e4024=gait;
point.y=(_e4002.y+((((_e4004.z-62f)*(_e4008+_e4009))+((0.023f*sin(_e4013))*sin(_e4016)))+(0.116f*max(0f,(_e4022.y*sin(_e4024))))));
}
}
let _e4031=kind;
let _e4034=kind;
if((_e4031==25i)||(_e4034==26i)){
{
let _e4038=kind;
if(_e4038==25i){
let _e4043=global.transport;
local_40=(90f*sin((0.07853982f*_e4043)));
}
else{
let _e4048=global.transport;
let _e4051=((13.2f*_e4048)+132f);
local_40=((_e4051-(floor((_e4051/264f))*264f))-132f);
}
let _e4060=local_40;
journey=_e4060;
let _e4062=point;
let _e4064=point;
let _e4066=uv;
let _e4067=journey;
let _e4069=(_e4064.xz+(_e4066*_e4067));
point.x=_e4069.x;
point.z=_e4069.y;
let _e4074=kind;
if(_e4074==25i){
let _e4078=point;
let _e4081=journey;
let _e4083=journey;
let _e4086=journey;
point.y=(_e4078.y+(((0.0015f*_e4081)*_e4083)+(0.085f*_e4086)));
}
}
}
let _e4090=kind;
if(_e4090==13i){
{
let _e4093=global.transport;
let _e4096=uv;
a_1=((_e4093*0.07853982f)+_e4096.y);
let _e4100=point;
let _e4102=point;
let _e4104=a_1;
let _e4108=a_1;
let _e4113=(_e4102.xz+vec2f((sin(_e4104)*78f),(cos(_e4108)*67f)));
point.x=_e4113.x;
point.z=_e4113.y;
let _e4119=point;
let _e4122=a_1;
let _e4127=uv;
let _e4131=a_1;
let _e4134=uv;
let _e4141=a_1;
point.y=(_e4119.y+((3f*sin((_e4122*2f)))+(_e4127.x*(0.18f+((0.38f*sin(((_e4131*51f)+_e4134.y)))*smoothstep(0.3f,0.9f,sin((_e4141*5f))))))));
}
}
let _e4151=kind;
let _e4154=kind;
if((_e4151==37i)||(_e4154==38i)){
{
let _e4158=uv;
seed=dot(_e4158,vec2f(0.18f,0.21f));
let _e4164=seed;
let _e4165=global.transport;
swell=(_e4164+(_e4165*1.5707964f));
let _e4170=kind;
if(_e4170==37i){
let _e4174=seed;
let _e4175=global.transport;
local_41=(0.13f*sin((_e4174+(_e4175*0.31415927f))));
}
else{
let _e4181=seed;
let _e4182=global.transport;
local_41=(_e4181+(_e4182*0.05235988f));
}
let _e4187=local_41;
a_2=_e4187;
let _e4189=a_2;
let _e4191=a_2;
let _e4193=a_2;
let _e4196=a_2;
turn=mat2x2f(vec2f(cos(_e4189),sin(_e4191)),vec2f(-(sin(_e4193)),cos(_e4196)));
let _e4202=uv;
let _e4203=kind;
if(_e4203==38i){
let _e4206=turn;
local_42=(_e4206*vec2f(0f,-40f));
}
else{
local_42=vec2(0f);
}
let _e4215=local_42;
center=(_e4202+_e4215);
let _e4218=p_1;
let _e4220=uv;
local_43=(_e4218.xz-_e4220);
let _e4225=global.weather;
let _e4229=swell;
roll=((0.022f+(0.033f*_e4225.w))*sin(_e4229));
let _e4233=point;
let _e4235=center;
let _e4236=turn;
let _e4237=local_43;
let _e4239=roll;
let _e4240=p_1;
let _e4246=(_e4235+(_e4236*(_e4237+vec2f(0f,(_e4239*_e4240.y)))));
point.x=_e4246.x;
point.z=_e4246.y;
let _e4252=point;
let _e4255=swell;
let _e4258=roll;
let _e4259=local_43;
point.y=(_e4252.y+((0.095f*cos(_e4255))-(_e4258*_e4259.y)));
let _e4264=N;
let _e4266=turn;
let _e4267=n_1;
let _e4269=(_e4266*_e4267.xz);
N.x=_e4269.x;
N.z=_e4269.y;
}
}
let _e4274=kind;
if(_e4274==48i){
{
let _e4277=uv;
t_2=_e4277.x;
let _e4280=global.weather;
let _e4284=p_1;
let _e4286=gust(_e4284.xz);
w=clamp((_e4280.w*(1f+(0.24f*_e4286))),0f,1f);
let _e4295=global.time;
let _e4298=t_2;
let _e4302=uv;
let _e4306=p_1;
angle_3=((((7.4f*_e4295)-(8f*_e4298))+(0.41f*_e4302.y))+dot(_e4306.xz,vec2f(0.11f,0.28f)));
let _e4314=global.downwind;
let _e4317=global.downwind;
side_3=vec2f(-(_e4314.y),_e4317.x);
let _e4323=w;
lift=(0.19f+(1.36f*_e4323));
let _e4327=point;
let _e4329=point;
let _e4331=global.downwind;
let _e4334=t_2;
let _e4336=lift;
let _e4341=side_3;
let _e4342=angle_3;
let _e4345=t_2;
let _e4347=w;
let _e4352=(_e4329.xz+((_e4331*(0.044f+((1.6f*_e4334)*sin(_e4336))))+((((_e4341*sin(_e4342))*_e4345)*_e4347)*0.19f)));
point.x=_e4352.x;
point.z=_e4352.y;
let _e4358=point;
let _e4361=uv;
let _e4366=t_2;
let _e4368=lift;
let _e4372=w;
let _e4374=angle_3;
point.y=(_e4358.y-(((0.86f*_e4361.y)+0.03f)+(_e4366*((1.6f*cos(_e4368))+((0.06f*_e4372)*sin((_e4374*1.27f)))))));
let _e4383=side_3;
let _e4386=side_3;
let _e4389=global.downwind;
let _e4392=global.downwind;
let _e4395=angle_3;
let _e4398=t_2;
let _e4400=w;
N=normalize((vec3f(_e4383.x,0.18f,_e4386.y)+((((vec3f(_e4389.x,0f,_e4392.y)*cos(_e4395))*_e4398)*_e4400)*1.1f)));
}
}
let _e4406=kind;
if(_e4406==49i){
{
let _e4409=global.time;
if(_e4409>0f){
let _e4415=n_1;
let _e4420=global.eye;
let _e4421=p_1;
local_44=(1f-smoothstep(5f,(27f+(_e4415.y*2.3f)),distance(_e4420,_e4421)));
}
else{
local_44=0f;
}
let _e4427=local_44;
lift_1=_e4427;
let _e4429=global.time;
let _e4432=n_1;
flap=sin(((_e4429*32f)+(_e4432.y*3f)));
let _e4439=n_1;
away=_e4439.xz;
let _e4442=point;
let _e4444=point;
let _e4446=away;
let _e4447=uv;
let _e4449=lift_1;
let _e4451=n_1;
let _e4457=away;
let _e4460=away;
let _e4463=uv;
let _e4468=lift_1;
let _e4473=(_e4444.xz+((_e4446*(_e4447.y+(_e4449*(6f+_e4451.y))))+((vec2f(-(_e4457.y),_e4460.x)*_e4463.x)*(0.34f+(0.66f*_e4468)))));
point.x=_e4473.x;
point.z=_e4473.y;
let _e4479=point;
let _e4481=lift_1;
let _e4483=n_1;
let _e4487=uv;
let _e4492=flap;
let _e4495=lift_1;
point.y=(_e4479.y+((_e4481*(4.41f+_e4483.y))+(abs(_e4487.x)*mix(-0.11f,(_e4492*0.88f),_e4495))));
N=vec3f(0f,1f,0f);
}
}
let _e4504=kind;
if(_e4504==50i){
{
let _e4507=global.transport;
let _e4510=uv;
a_3=((_e4507*0.14279966f)+(_e4510.x*0.012f));
let _e4516=a_3;
let _e4518=a_3;
let _e4520=a_3;
let _e4523=a_3;
orbit=mat2x2f(vec2f(cos(_e4516),sin(_e4518)),vec2f(-(sin(_e4520)),cos(_e4523)));
let _e4529=p_1;
let _e4531=uv;
local_45=(_e4529.xz-_e4531);
let _e4534=point;
let _e4536=uv;
let _e4537=orbit;
let _e4538=local_45;
let _e4544=(_e4536+(_e4537*(_e4538+vec2f(138f,0f))));
point.x=_e4544.x;
point.z=_e4544.y;
let _e4550=point;
let _e4552=local_45;
let _e4557=a_3;
point.y=(_e4550.y+((_e4552.x*0.28f)+(6f*sin((_e4557*2f)))));
let _e4564=N;
let _e4566=orbit;
let _e4567=n_1;
let _e4569=(_e4566*_e4567.xz);
N.x=_e4569.x;
N.z=_e4569.y;
}
}
let _e4574=kind;
if(_e4574==51i){
{
let _e4577=global.time;
let _e4580=n_1;
let _e4585=n_1;
age_2=fract(((_e4577*(0.24f+(0.075f*_e4580.z)))+_e4585.z));
let _e4590=global.time;
let _e4593=n_1;
a_4=((_e4590*6f)+(_e4593.z*15f));
let _e4602=age_2;
let _e4608=age_2;
size=((0.112f*smoothstep(0f,0.12f,_e4602))*(1f-smoothstep(0.78f,1f,_e4608)));
let _e4613=global.time;
let _e4616=global.season;
if((_e4613==0f)||(_e4616==2f)){
size=0f;
}
let _e4621=global.ranges;
if(_e4621.x>0f){
let _e4625=size;
let _e4627=global.ranges;
let _e4631=global.ranges;
let _e4633=p_1;
let _e4635=global.eye;
size=(_e4625*(1f-smoothstep((_e4627.x*0.64f),_e4631.x,distance(_e4633.xz,_e4635.xz))));
}
let _e4641=point;
let _e4643=point;
let _e4645=global.downwind;
let _e4646=global.weather;
let _e4649=age_2;
let _e4653=a_4;
let _e4657=a_4;
let _e4665=(_e4643.xz+((((_e4645*_e4646.w)*_e4649)*8.4f)+(vec2f(sin((_e4653*0.47f)),cos((_e4657*0.34f)))*0.46f)));
point.x=_e4665.x;
point.z=_e4665.y;
let _e4670=point;
let _e4672=point;
let _e4674=size;
let _e4675=a_4;
let _e4677=a_4;
let _e4679=a_4;
let _e4682=a_4;
let _e4688=uv;
let _e4690=(_e4672.xz+((_e4674*mat2x2f(vec2f(cos(_e4675),sin(_e4677)),vec2f(-(sin(_e4679)),cos(_e4682))))*_e4688));
point.x=_e4690.x;
point.z=_e4690.y;
let _e4696=point;
let _e4700=age_2;
let _e4704=a_4;
let _e4708=size;
let _e4709=uv;
let _e4712=a_4;
point.y=(_e4696.y+(((3.7f*(1f-_e4700))+(0.35f*sin(_e4704)))+((_e4708*_e4709.x)*cos(_e4712))));
let _e4717=global.season;
if(_e4717!=1f){
tint=vec3f(0.35f,0.51f,0.08f);
}
let _e4724=a_4;
let _e4727=a_4;
N=normalize(vec3f(sin(_e4724),1f,cos(_e4727)));
}
}
let _e4731=kind;
if(_e4731==41i){
{
let _e4734=global.transport;
let _e4737=uv;
drift=((_e4734*0.02617994f)+_e4737.x);
let _e4741=global.transport;
let _e4744=uv;
heat=((_e4741*0.31415927f)+_e4744.x);
let _e4748=point;
let _e4750=point;
let _e4753=drift;
let _e4757=drift;
let _e4761=global.downwind;
let _e4762=global.weather;
let _e4768=(_e4750.xz+(vec2f((28f*sin(_e4753)),(23f*cos(_e4757)))+((_e4761*_e4762.w)*11f)));
point.x=_e4768.x;
point.z=_e4768.y;
let _e4774=point;
let _e4778=drift;
let _e4783=heat;
point.y=(_e4774.y+((5f*sin((3f*_e4778)))+(1.46f*sin(_e4783))));
let _e4791=heat;
uv.x=smoothstep(0.77f,0.95f,cos(_e4791));
}
}
let _e4794=kind;
if(_e4794==70i){
{
let _e4797=rgb_1;
let _e4799=n_1;
let _e4801=global.time;
a_5=fract((_e4797.x+(_e4799.y*_e4801)));
let _e4807=a_5;
let _e4810=a_5;
arc_1=((4f*_e4807)*(1f-_e4810));
let _e4814=global.time;
if(_e4814<=0f){
{
gl_Position=vec4f(0f,0f,2f,1f);
return;
}
}
let _e4822=point;
let _e4823=n_1;
let _e4825=a_5;
let _e4827=rgb_1;
let _e4829=arc_1;
let _e4831=n_1;
let _e4833=a_5;
point=(_e4822+vec3f((_e4823.x*_e4825),(_e4827.y*_e4829),(_e4831.z*_e4833)));
let _e4837=rgb_1;
let _e4840=arc_1;
radius_2=(_e4837.z*min(1f,(_e4840*3f)));
let _e4846=point;
let _e4847=radius_2;
let _e4848=global.right;
let _e4849=uv;
let _e4852=global.up;
let _e4853=uv;
let _e4859=a_5;
point=(_e4846+(_e4847*((_e4848*_e4849.x)+((_e4852*_e4853.y)*(1f+(0.85f*abs(((2f*_e4859)-1f))))))));
let _e4874=a_5;
tint=vec3f(1f,(0.22f+(0.49f*(1f-_e4874))),0.027f);
}
}
let _e4880=kind;
if(_e4880==66i){
{
let _e4883=rgb_1;
let _e4885=global.guidePanel;
here=(_e4883.x==_e4885.x);
let _e4889=rgb_1;
pick=i32((abs(_e4889.y)-1f));
let _e4897=here;
let _e4898=pick;
let _e4899=global.guidePanel;
if(_e4897&&(_e4898==i32(_e4899.y))){
local_46=1f;
}
else{
local_46=0f;
}
let _e4907=local_46;
tint.x=_e4907;
let _e4908=rgb_1;
if(_e4908.y<0f){
{
let _e4912=here;
if _e4912{
let _e4913=pick;
let _e4915=global.guideAngles[_e4913];
local_47=_e4915;
}
else{
let _e4916=rgb_1;
local_47=_e4916.z;
}
let _e4919=local_47;
a_6=_e4919;
let _e4924=a_6;
let _e4926=a_6;
let _e4929=a_6;
let _e4931=a_6;
let _e4936=uv;
uv=((vec2f(272f,976f)+(mat2x2f(vec2f(cos(_e4924),-(sin(_e4926))),vec2f(sin(_e4929),cos(_e4931)))*_e4936))/vec2(1024f));
}
}
}
}
let _e4942=point;
let _e4943=global.eye;
d=(_e4942-_e4943);
let _e4946=d;
let _e4947=global.forward;
z=dot(_e4946,_e4947);
let _e4950=d;
let _e4951=global.right;
let _e4953=global.lens;
let _e4956=d;
let _e4957=global.up;
let _e4959=global.lens;
let _e4962=z;
let _e4967=z;
gl_Position=vec4f((dot(_e4950,_e4951)*_e4953.x),(dot(_e4956,_e4957)*_e4959.y),((_e4962*1.000009f)-0.26f),_e4967);
return;
}
fn main_1(){
let _e166=gl_InstanceIndex_1;
actorVarying=u32(_e166);
body();
let _e169=gl_Position;
let _e171=gl_Position;
gl_Position.z=((_e169.z+_e171.w)*0.5f);
let _e177=gl_Position;
gl_Position.y= -(_e177.y);
return;
}
@vertex fn main(@location(0)p:vec3f,@location(1)n:vec3f,@location(2)rgb:vec3f,@location(3)st:vec3f,@builtin(instance_index)gl_InstanceIndex:u32,@builtin(vertex_index)gl_VertexIndex:u32)->VertexOutput{
p_1=p;
n_1=n;
rgb_1=rgb;
st_1=st;
gl_InstanceIndex_1=gl_InstanceIndex;
gl_VertexIndex_1=gl_VertexIndex;
main_1();
if(draw.instanced==2u&&actors[actorSlot()].shade<0.01f){
gl_Position=vec4f(0f,0f,2f,1f);
}
let _e187=point;
let _e189=N;
let _e191=tint;
let _e193=localPos;
let _e195=uv;
let _e197=kind;
let _e199=gl_Position;
let _e201=actorVarying;
return VertexOutput(_e187,_e189,_e191,_e193,_e195,_e197,_e199,_e201);
}
`,fragment:`diagnostic(off,derivative_uniformity);
struct Scene{
tyrePlane:array<vec4f,66>,guidePanel:vec2f,guideAngles:vec4f,eye:vec3f,forward:vec3f,right:vec3f,up:vec3f,light:vec3f,downwind:vec2f,weather:vec4f,time:f32,transport:f32,season:f32,spraySpeed:f32,breath:vec3f,castShadow:i32,lens:vec2f,windTravel:vec2f,ranges:vec4f,sky:vec3f,horizon:vec3f,fill:vec3f,beam:vec3f,glow:vec3f,anchor:vec3f,sunView:mat3x3f,shadows:i32,twilight:f32,front:f32,detailLevel:f32,shelter:f32,seaAir:f32,snowRise:f32,roadFilm:vec3f,boreAxis:vec3f,vent:vec3f,tube:f32,lavaLight:vec2f,bore:vec4f,cloudTravel:vec2f,stormBank:vec4f,headlamp:vec4f,hdr:i32,}
struct Actor{
bones:array<mat4x4f,15>,chain:array<vec4f,8>,cogs:array<vec4f,3>,basis:mat3x3f,cockpit:vec4f,bikeSet:vec4f,trim:vec4f,origin:vec3f,opacity:f32,roadNormal:vec3f,shade:f32,fit:vec3f,kitIndex:f32,drive:vec3f,shifting:f32,accessory:vec3f,bib:i32,flutter:vec3f,hairColor:vec3f,shades:vec3f,jersey:vec3f,complexion:vec3f,helmet:vec3f,shoe:vec3f,paint:vec3f,brakes:vec2f,groom:vec2f,equipment:vec2f,finish:vec2f,freehub:vec2f,spin:vec2f,steer:vec2f,chassis:vec2f,}
;
struct Draw{
actor:i32,opacity:f32,record:u32,instanced:u32,}
@group(2)@binding(0)var<uniform>draw:Draw;
@group(3)@binding(0)var<storage,read>actors:array<Actor>;
fn actorData(i:u32)->Actor{
return actors[i];
}
fn actorSlot()->u32{
return select(draw.record,actorVarying_1,draw.instanced!=0u);
}
fn actorFade()->f32{
if(draw.instanced==1u){
return actors[actorSlot()].opacity;
}
if(draw.instanced==2u){
return actors[actorSlot()].shade;
}
return draw.opacity;
}
struct FragmentOutput{
@location(0)pixel:vec4f,}
const span:f32=24576f;
const thickness:f32=740f;
@group(1)@binding(0)var<uniform>global:Scene;
@group(0)@binding(0)var grain_t:texture_2d<f32>;
@group(0)@binding(1)var grain_s:sampler;
@group(0)@binding(2)var forest_t:texture_2d<f32>;
@group(0)@binding(3)var forest_s:sampler;
@group(0)@binding(4)var ridge_t:texture_2d<f32>;
@group(0)@binding(5)var ridge_s:sampler;
@group(0)@binding(6)var occlusion_t:texture_depth_2d;
@group(0)@binding(7)var occlusion_s:sampler_comparison;
var<private>point_1:vec3f;
var<private>N_1:vec3f;
var<private>tint_1:vec3f;
var<private>localPos_1:vec3f;
var<private>uv_1:vec2f;
var<private>kind_1:i32;
var<private>pixel:vec4f;
var<private>actorVarying_1:u32;
fn gust(pos:vec2f)->f32{
var pos_1:vec2f;
var q:vec2f;
pos_1=pos;
let _e169=pos_1;
let _e170=global.windTravel;
q=((_e169-_e170)/vec2(64f));
let _e177=q;
let _e185=q;
return((0.61f*sin(dot(_e177,vec2f(17f,8f))))+(0.39f*sin(dot(_e185,vec2f(-9f,29f)))));
}
fn noise2_(p:vec2f)->f32{
var p_1:vec2f;
p_1=p;
let _e169=p_1;
let _e170=textureSample(grain_t,grain_s,_e169);
return _e170.x;
}
fn sq(x:f32)->f32{
var x_1:f32;
x_1=x;
let _e169=x_1;
let _e170=x_1;
return(_e169*_e170);
}
fn numberInk(p_2:vec2f)->f32{
var p_3:vec2f;
var mask:array<i32,10> =array<i32,10>(63i,6i,91i,79i,102i,109i,125i,7i,127i,111i);
var local:i32;
var local_1:i32;
var count:i32;
var x_2:f32;
var cell:i32;
var local_2:i32;
var local_3:i32;
var factor:i32;
var bits:i32;
var q_1:vec2f;
var y:f32;
var local_4:i32;
var local_5:i32;
var local_6:i32;
var vertical:i32;
var local_7:i32;
var local_8:i32;
var horizontal:i32;
var d:f32=2f;
var local_9:f32;
var aa:f32;
var local_10:f32;
p_3=p_2;
let _e181=actors[actorSlot()].bib;
if(_e181>=100i){
local_1=3i;
}
else{
let _e185=actors[actorSlot()].bib;
if(_e185>=10i){
local=2i;
}
else{
local=1i;
}
let _e191=local;
local_1=_e191;
}
let _e193=local_1;
count=_e193;
let _e195=p_3;
let _e202=count;
x_2=(((_e195.x-0.5f)*3.45f)+(0.5f*f32(_e202)));
let _e207=x_2;
cell=i32(floor(_e207));
let _e211=cell;
let _e212=count;
if(_e211==(_e212-3i)){
local_3=100i;
}
else{
let _e217=cell;
let _e218=count;
if(_e217==(_e218-2i)){
local_2=10i;
}
else{
local_2=1i;
}
let _e225=local_2;
local_3=_e225;
}
let _e227=local_3;
factor=_e227;
let _e229=actors[actorSlot()].bib;
let _e230=factor;
let _e235=mask[((_e229/_e230)%10i)];
bits=_e235;
let _e237=x_2;
let _e241=p_3;
q_1=vec2f((fract(_e237)-0.5f),((_e241.y-0.5f)*2.08f));
let _e249=q_1;
y=abs(_e249.y);
let _e253=q_1;
if(_e253.x>0f){
let _e257=q_1;
if(_e257.y>0f){
local_4=2i;
}
else{
local_4=4i;
}
let _e264=local_4;
local_6=_e264;
}
else{
let _e265=q_1;
if(_e265.y>0f){
local_5=32i;
}
else{
local_5=16i;
}
let _e272=local_5;
local_6=_e272;
}
let _e274=local_6;
vertical=_e274;
let _e276=y;
if(_e276<0.3f){
local_8=64i;
}
else{
let _e280=q_1;
if(_e280.y>0f){
local_7=1i;
}
else{
local_7=8i;
}
let _e287=local_7;
local_8=_e287;
}
let _e289=local_8;
horizontal=_e289;
let _e293=bits;
let _e294=vertical;
if((_e293&_e294)!=0i){
let _e298=d;
let _e299=q_1;
let _e305=y;
d=min(_e298,max(abs((abs(_e299.x)-0.31f)),(abs((_e305-0.3f))-0.31f)));
}
let _e313=bits;
let _e314=horizontal;
if((_e313&_e314)!=0i){
let _e318=d;
let _e319=y;
let _e320=horizontal;
if(_e320==64i){
local_9=0f;
}
else{
local_9=0.6f;
}
let _e326=local_9;
let _e329=q_1;
d=min(_e318,max(abs((_e319-_e326)),(abs(_e329.x)-0.34f)));
}
let _e336=p_3;
let _e337=fwidth(_e336);
aa=clamp((length(_e337)*0.78f),0.007f,0.08f);
let _e345=cell;
let _e348=cell;
let _e349=count;
if((_e345>=0i)&&(_e348<_e349)){
let _e354=aa;
let _e357=aa;
let _e359=d;
local_10=(1f-smoothstep((0.083f-_e354),(0.094f+_e357),_e359));
}
else{
local_10=0f;
}
let _e364=local_10;
return _e364;
}
fn film(c:vec3f)->vec3f{
var c_1:vec3f;
var hi:vec3f;
c_1=c;
let _e169=global.hdr;
if(_e169!=0i){
{
let _e172=c_1;
return max(_e172,vec3(0f));
}
}
let _e176=c_1;
hi=max((_e176-vec3(0.79f)),vec3(0f));
let _e184=c_1;
let _e188=hi;
let _e190=hi;
return(min(_e184,vec3(0.79f))+(_e188/(vec3(1f)+(_e190*4.2f))));
}
fn visibility(d_1:f32,facing:f32)->f32{
var d_2:f32;
var facing_1:f32;
var reach:f32;
var q_2:vec3f;
var lit:f32;
var soft:f32;
var dxy:vec2f;
var taps:f32;
d_2=d_1;
facing_1=facing;
let _e173=global.ranges;
reach=mix(43f,19f,_e173.z);
let _e177=global.shadows;
let _e180=d_2;
let _e181=reach;
if((_e177==0i)||(_e180>_e181)){
return 1f;
}
let _e187=global.sunView;
let _e188=point_1;
let _e189=global.anchor;
q_2=(vec3(0.5f)+(0.5f*(_e187*(_e188-_e189))));
let _e197=q_2;
let _e202=facing_1;
q_2.z=(_e197.z-((0.068f+(0.196f*(1f-_e202)))/360f));
let _e209=q_2;
let _e212=textureSampleCompare(occlusion_t,occlusion_s,_e209.xy,_e209.z);
lit=_e212;
let _e215=global.ranges;
let _e221=d_2;
soft=((1f-_e215.z)*(1f-smoothstep(23f,28f,_e221)));
let _e226=soft;
let _e229=lit;
if((_e226>0f)&&(_e229>0.001f)){
{
let _e235=textureDimensions(occlusion_t,0i);
dxy=(vec2(0.77f)/vec2f(vec2i(_e235)));
let _e241=q_2;
let _e242=dxy;
let _e247=(_e241+vec3f(_e242.x,_e242.y,0f));
let _e250=textureSampleCompare(occlusion_t,occlusion_s,_e247.xy,_e247.z);
let _e251=q_2;
let _e252=dxy;
let _e257=(_e251-vec3f(_e252.x,_e252.y,0f));
let _e260=textureSampleCompare(occlusion_t,occlusion_s,_e257.xy,_e257.z);
let _e262=q_2;
let _e263=dxy;
let _e265=dxy;
let _e270=(_e262+vec3f(_e263.x,-(_e265.y),0f));
let _e273=textureSampleCompare(occlusion_t,occlusion_s,_e270.xy,_e270.z);
let _e275=q_2;
let _e276=dxy;
let _e279=dxy;
let _e283=(_e275+vec3f(-(_e276.x),_e279.y,0f));
let _e286=textureSampleCompare(occlusion_t,occlusion_s,_e283.xy,_e283.z);
taps=(((_e250+_e260)+_e273)+_e286);
let _e289=lit;
let _e290=taps;
let _e293=soft;
lit=mix(_e289,(_e290*0.25f),(_e293*0.6666667f));
}
}
let _e299=lit;
let _e301=reach;
let _e304=reach;
let _e305=d_2;
return mix(_e299,1f,smoothstep((_e301*0.67f),_e304,_e305));
}
fn shafts(v:vec3f,d_3:f32,sun:f32)->vec3f{
var v_1:vec3f;
var d_4:f32;
var sun_1:f32;
var reach_1:f32;
var exposure:f32=0f;
var start:vec3f;
var ray:vec3f;
var i:i32=0i;
var t:f32;
var scatter:f32;
v_1=v;
d_4=d_3;
sun_1=sun;
let _e173=global.shadows;
let _e176=global.ranges;
let _e181=global.detailLevel;
let _e185=sun_1;
let _e189=d_4;
let _e193=global.shelter;
if((((((_e173==0i)||(_e176.z>=1f))||(_e181<1.5f))||(_e185<0.46f))||(_e189<3f))||(_e193>0.94f)){
return vec3(0f);
}
let _e200=d_4;
reach_1=min(29f,_e200);
let _e207=global.sunView;
let _e209=global.eye;
let _e210=global.anchor;
start=(vec3(0.5f)+((0.5f*_e207)*(_e209-_e210)));
let _e217=global.sunView;
let _e219=v_1;
let _e220=reach_1;
ray=((0.5f*_e217)*(_e219*_e220));
loop{
let _e226=i;
if!((_e226<5i)){
break;
}
{
let _e233=i;
t=((f32(_e233)+0.5f)*0.2f);
let _e240=exposure;
let _e242=start;
let _e243=ray;
let _e244=t;
let _e246=(_e242+(_e243*_e244));
let _e249=textureSampleCompare(occlusion_t,occlusion_s,_e246.xy,_e246.z);
exposure=(_e240+(0.2f*_e249));
}
continuing{
let _e230=i;
i=(_e230+1i);
}
}
let _e254=global.weather;
let _e259=global.front;
let _e263=global.ranges;
scatter=(((0.082f+(0.147f*_e254.y))+(0.061f*_e259))*(1f-_e263.z));
let _e268=global.glow;
let _e269=scatter;
let _e271=exposure;
let _e273=sun_1;
let _e277=reach_1;
let _e282=global.shelter;
let _e286=global.weather;
return((((((_e268*_e269)*_e271)*pow(_e273,6f))*(_e277/29f))*(1f-_e282))*(1f-(_e286.x*0.76f)));
}
fn cloudBase()->f32{
let _e170=global.eye;
return max(3720f,(_e170.y+450f));
}
fn cloudUV(p_4:vec3f,ray_1:vec3f)->vec2f{
var p_5:vec3f;
var ray_2:vec3f;
var rise:f32;
p_5=p_4;
ray_2=ray_1;
let _e174=cloudBase();
let _e179=p_5;
rise=max(0f,((_e174+370f)-_e179.y));
let _e184=p_5;
let _e186=ray_2;
let _e188=rise;
let _e190=ray_2;
let _e199=global.cloudTravel;
return(((_e184.xz+(_e186.xz*(_e188/max(0.045f,_e190.y))))/vec2(24576f))-_e199);
}
fn cloudCover(q_3:vec2f)->f32{
var q_4:vec2f;
var bank:f32;
q_4=q_3;
let _e171=q_4;
let _e172=noise2_(_e171);
bank=_e172;
let _e175=bank;
let _e178=q_4;
let _e181=noise2_((_e178*3f));
bank=((0.72f*_e175)+(0.28f*_e181));
let _e184=bank;
let _e186=global.weather;
let _e191=global.front;
return((_e184+(0.115f*_e186.x))+(0.054f*_e191));
}
fn cloudVolume(v_2:vec3f,sun_2:f32,q_5:vec2f,wall:f32,low:vec3f,high:vec3f)->vec4f{
var v_3:vec3f;
var sun_3:f32;
var q_6:vec2f;
var wall_1:f32;
var low_1:vec3f;
var high_1:vec3f;
var local_11:i32;
var count_1:i32;
var stepSize:f32;
var trans:f32=1f;
var depth:f32=0.030110678f;
var across:vec2f;
var footprint:f32;
var mip:f32;
var phase:f32;
var colour:vec3f=vec3(0f);
var j:i32=0i;
var t_1:f32;
var h:f32;
var p_6:vec2f;
var broad:f32;
var billow:f32;
var wisp:f32;
var density:f32;
var water:f32;
var absorb:f32;
var ahead:vec2f;
var shadow:f32;
var direct:f32;
var scattering:vec3f;
v_3=v_2;
sun_3=sun_2;
q_6=q_5;
wall_1=wall;
low_1=low;
high_1=high;
let _e181=global.detailLevel;
if(_e181>2.5f){
local_11=7i;
}
else{
local_11=4i;
}
let _e187=local_11;
count_1=_e187;
let _e190=count_1;
stepSize=(1f/f32(_e190));
let _e200=v_3;
let _e202=depth;
let _e203=v_3;
across=(_e200.xz*(_e202/max(_e203.y,0.06f)));
let _e210=q_6;
let _e211=fwidth(_e210);
let _e213=across;
let _e215=stepSize;
footprint=max(length(_e211),((length(_e213)*_e215)*0.63f));
let _e222=footprint;
let _e224=textureDimensions(grain_t,0i);
mip=log2(max(1f,(_e222*f32(vec2i(_e224).x))));
let _e234=sun_3;
phase=(0.27f+(0.48f*pow(_e234,8f)));
loop{
let _e245=j;
if!((_e245<7i)){
break;
}
{
let _e252=j;
let _e253=count_1;
if(_e252>=_e253){
break;
}
let _e255=j;
let _e259=stepSize;
t_1=((f32(_e255)+0.5f)*_e259);
let _e262=t_1;
let _e265=t_1;
h=(_e262*(0.65f+(0.35f*_e265)));
let _e270=q_6;
let _e271=h;
let _e274=across;
p_6=(_e270+((_e271-0.5f)*_e274));
let _e278=p_6;
let _e279=mip;
let _e280=textureSampleLevel(grain_t,grain_s,_e278,_e279);
broad=_e280.x;
let _e283=p_6;
let _e286=h;
let _e295=mip;
let _e298=textureSampleLevel(grain_t,grain_s,((_e283*3f)+((_e286-0.5f)*vec2f(0.11f,-0.087f))),(_e295+1.35f));
billow=_e298.x;
let _e301=p_6;
let _e304=h;
let _e311=mip;
let _e314=textureSampleLevel(grain_t,grain_s,((_e301*9f)+(_e304*vec2f(-0.31f,0.19f))),(_e311+2.54f));
wisp=_e314.x;
let _e318=broad;
let _e321=billow;
let _e325=wisp;
let _e331=global.weather;
let _e336=global.front;
let _e340=wall_1;
density=((((((0.64f*_e318)+(0.36f*_e321))+(0.2f*(_e325-0.5f)))+(0.115f*_e331.x))+(0.054f*_e336))+(0.15f*_e340));
let _e344=density;
let _e346=h;
let _e347=sq(_e346);
let _e353=h;
density=(_e344-((0.15f*_e347)+(0.056f*(1f-smoothstep(0f,0.21f,_e353)))));
let _e361=density;
water=smoothstep(0.47f,0.6f,_e361);
let _e365=water;
let _e367=stepSize;
let _e371=t_1;
let _e377=v_3;
absorb=(1f-exp2((((-(_e365)*_e367)*(0.65f+(0.7f*_e371)))*min(10f,(3.3f/max(_e377.y,0.04f))))));
let _e387=p_6;
let _e388=global.light;
let _e390=depth;
let _e392=h;
let _e398=global.light;
ahead=(_e387+(_e388.xz*(((_e390*(1f-_e392))*0.58f)/max(0.12f,_e398.y))));
let _e407=ahead;
let _e408=mip;
let _e409=textureSampleLevel(grain_t,grain_s,_e407,_e408);
let _e412=global.weather;
let _e417=wall_1;
shadow=smoothstep(0.38f,0.68f,((_e409.x+(0.11f*_e412.x))+(0.14f*_e417)));
let _e422=shadow;
let _e425=h;
let _e431=global.light;
direct=exp2((((-(_e422)*(1f-_e425))*2.8f)/max(0.3f,_e431.y)));
let _e437=low_1;
let _e440=high_1;
let _e445=h;
let _e449=direct;
scattering=mix((_e437*0.86f),(_e440*1.16f),vec3(((0.2f+(0.25f*_e445))+(0.55f*_e449))));
let _e455=scattering;
let _e456=global.glow;
let _e457=phase;
let _e459=direct;
let _e462=water;
let _e469=sun_3;
let _e474=water;
scattering=(_e455+((((_e456*_e457)*_e459)*(1f-(_e462*0.5f)))*(1f+((1.6f*pow(_e469,12f))*(1f-_e474)))));
let _e480=colour;
let _e481=trans;
let _e482=absorb;
let _e484=scattering;
colour=(_e480+((_e481*_e482)*_e484));
let _e487=trans;
let _e489=absorb;
trans=(_e487*(1f-_e489));
}
continuing{
let _e249=j;
j=(_e249+1i);
}
}
let _e492=colour;
let _e494=trans;
return vec4f(_e492.x,_e492.y,_e492.z,(1f-_e494));
}
fn plume(c_2:vec3f,v_4:vec3f,depth_1:f32)->vec3f{
var c_3:vec3f;
var v_5:vec3f;
var depth_2:f32;
var centre:vec3f;
var t_2:f32;
var q_7:vec3f;
var h_1:f32;
var drift:vec2f;
var radius:f32;
var crosswind:f32;
var p_7:vec2f;
var curl:f32;
var haze:f32;
var r:f32;
var density_1:f32;
var steam:vec3f;
var fountain:f32;
var flare:f32;
c_3=c_2;
v_5=v_4;
depth_2=depth_1;
let _e175=global.bore;
let _e179=global.tube;
let _e183=depth_2;
if(((_e175.w==0f)||(_e179>0f))||(_e183<230f)){
let _e187=c_3;
return _e187;
}
let _e188=global.vent;
let _e189=global.eye;
centre=(_e188-_e189);
let _e192=centre;
let _e194=v_5;
let _e198=v_5;
let _e200=v_5;
t_2=(dot(_e192.xz,_e194.xz)/max(0.01f,dot(_e198.xz,_e200.xz)));
let _e206=t_2;
let _e209=t_2;
let _e210=depth_2;
let _e213=t_2;
if(((_e206<=0f)||(_e209>=_e210))||(_e213>9800f)){
let _e217=c_3;
return _e217;
}
let _e218=t_2;
let _e219=v_5;
let _e221=centre;
q_7=((_e218*_e219)-_e221);
let _e224=q_7;
let _e229=q_7;
let _e234=q_7;
let _e236=q_7;
if(((_e224.y< -115f)||(_e229.y>625f))||(dot(_e234.xz,_e236.xz)>291600f)){
let _e244=c_3;
return _e244;
}
let _e245=q_7;
h_1=clamp((_e245.y/625f),0f,1f);
let _e256=h_1;
drift=(vec2f(176f,38f)*_e256);
let _e261=h_1;
radius=(58f+(206f*_e261));
let _e265=q_7;
let _e267=drift;
let _e269=v_5;
let _e272=v_5;
crosswind=dot((_e265.xz-_e267),vec2f(-(_e269.z),_e272.x));
let _e277=crosswind;
let _e278=q_7;
let _e281=global.time;
p_7=(vec2f(_e277,(_e278.y-(4f*_e281)))*0.00105f);
let _e289=p_7;
let _e292=global.time;
let _e296=noise2_(((0.56f*_e289)+vec2((0.002f*_e292))));
curl=_e296;
let _e299=curl;
let _e302=p_7;
let _e306=curl;
let _e310=noise2_(((_e302*1.79f)+vec2((0.04f*_e306))));
let _e314=p_7;
let _e317=noise2_((_e314*3.4f));
haze=(((0.54f*_e299)+(0.31f*_e310))+(0.15f*_e317));
let _e321=crosswind;
let _e322=radius;
let _e325=curl;
let _e331=radius;
r=(abs((_e321+((_e322*1.51f)*(_e325-0.5f))))/_e331);
let _e337=r;
let _e341=haze;
let _e350=q_7;
let _e357=h_1;
let _e364=t_2;
let _e370=haze;
density_1=(((((1f-smoothstep(0.12f,1.44f,((_e337+0.48f)-(1.23f*_e341))))*smoothstep(-115f,-24f,_e350.y))*(1f-smoothstep(0.25f,1f,_e357)))*(1f-smoothstep(4200f,9800f,_e364)))*smoothstep(0.09f,0.62f,_e370));
let _e374=global.fill;
let _e376=global.beam;
let _e381=haze;
steam=((_e374+(0.44f*_e376))*(0.14f+(0.77f*_e381)));
let _e391=haze;
let _e394=q_7;
fountain=(1f-smoothstep(-25f,(185f+(52f*_e391)),_e394.y));
let _e399=fountain;
let _e403=r;
flare=(_e399*(1f-smoothstep(0.25f,1.7f,_e403)));
let _e408=steam;
let _e413=flare;
let _e418=global.time;
let _e421=haze;
steam=(_e408+((vec3f(1.62f,0.36f,0.055f)*_e413)*(0.78f+(0.22f*sin(((0.94f*_e418)+(4f*_e421)))))));
let _e429=c_3;
let _e430=steam;
let _e431=density_1;
let _e438=flare;
let _e442=t_2;
return(mix(_e429,_e430,vec3(_e431))+((vec3f(0.31f,0.072f,0.012f)*_e438)*max(0f,(1f-(_e442/8100f)))));
}
fn skyColour(v_6:vec3f,sun_4:f32,haze_1:vec3f)->vec3f{
var v_7:vec3f;
var sun_5:f32;
var haze_2:vec3f;
var h_2:f32;
var c_4:vec3f;
var facing_2:f32;
var wall_2:f32;
var fade:f32;
var night:f32;
var low_2:vec3f;
var high_2:vec3f;
var k:vec2f;
var mask_1:f32=0f;
var layer:vec4f;
var clouds:f32;
var rim:f32;
var moon:f32;
var squall:vec3f;
var axis:vec2f;
var intersection:vec2f;
var col:f32;
var streak:f32;
var drift_1:f32;
var veil:f32;
var ca:f32;
var arc:vec3f;
var bow:vec3f;
var shine:f32;
var star:vec2f;
var spark:f32;
v_7=v_6;
sun_5=sun_4;
haze_2=haze_1;
let _e176=v_7;
h_2=max(0f,_e176.y);
let _e180=haze_2;
let _e181=global.sky;
let _e185=h_2;
c_4=mix(_e180,_e181,vec3((1f-exp((-4.6f*_e185)))));
let _e192=c_4;
let _e197=h_2;
c_4=(_e192*(1f-(0.43f*smoothstep(0.32f,1f,_e197))));
let _e202=v_7;
let _e204=global.stormBank;
facing_2=dot(_e202.xz,_e204.xy);
let _e208=global.front;
let _e212=facing_2;
let _e218=h_2;
wall_2=((_e208*smoothstep(-0.33f,0.82f,_e212))*(1f-smoothstep(0.11f,0.56f,_e218)));
let _e225=h_2;
fade=smoothstep(0.038f,0.19f,_e225);
let _e231=global.sky;
let _e233=global.sky;
night=(1f-smoothstep(0.03f,0.19f,(_e231.x+_e233.y)));
let _e243=global.sky;
let _e249=global.twilight;
low_2=mix(vec3f(0.54f,0.6f,0.69f),((_e243*0.79f)+vec3(0.055f)),vec3(_e249));
let _e257=global.glow;
let _e260=night;
let _e264=global.twilight;
high_2=mix(vec3f(1.04f,1.025f,1.01f),(_e257*(0.96f-(0.69f*_e260))),vec3(_e264));
let _e268=global.eye;
let _e269=v_7;
let _e270=cloudUV(_e268,_e269);
k=_e270;
let _e274=global.detailLevel;
let _e277=h_2;
if((_e274>1.5f)&&(_e277>0.038f)){
{
let _e281=v_7;
let _e282=sun_5;
let _e283=k;
let _e284=wall_2;
let _e285=low_2;
let _e286=high_2;
let _e287=cloudVolume(_e281,_e282,_e283,_e284,_e285,_e286);
let _e288=fade;
layer=(_e287*_e288);
let _e291=layer;
mask_1=_e291.w;
let _e293=c_4;
let _e295=mask_1;
let _e298=layer;
c_4=((_e293*(1f-_e295))+_e298.xyz);
}
}
else{
{
let _e301=k;
let _e302=cloudCover(_e301);
let _e304=wall_2;
clouds=(_e302+(0.15f*_e304));
let _e310=clouds;
let _e311=k;
let _e312=global.light;
let _e317=noise2_((_e311+(_e312.xz*0.011f)));
rim=smoothstep(0.028f,0.137f,(_e310-_e317));
let _e322=fade;
let _e326=clouds;
mask_1=((0.96f*_e322)*smoothstep(0.46f,0.615f,_e326));
let _e329=c_4;
let _e330=low_2;
let _e331=high_2;
let _e333=clouds;
let _e339=rim;
let _e346=mask_1;
c_4=mix(_e329,mix(_e330,_e331,vec3(clamp(((0.46f+((_e333-0.6f)*2.4f))+_e339),0f,1f))),vec3(_e346));
}
}
let _e349=c_4;
let _e350=global.glow;
let _e352=sun_5;
let _e357=sun_5;
let _e365=sun_5;
let _e372=mask_1;
c_4=(_e349+((_e350*(((0.24f*pow(_e352,16f))+(0.56f*pow(_e357,240f)))+(2.4f*smoothstep(0.99965f,0.99992f,_e365))))*(1f-(0.77f*_e372))));
let _e378=v_7;
moon=max(0f,dot(_e378,vec3f(0.36097598f,0.270732f,-0.8924128f)));
let _e392=c_4;
let _e398=mask_1;
let _e401=night;
let _e404=moon;
let _e411=moon;
c_4=(_e392+(((vec3f(0.71f,0.84f,1f)*(1f-_e398))*_e401)*((0.32f*pow(_e404,190f))+(1.83f*smoothstep(0.99956f,0.99966f,_e411)))));
let _e421=haze_2;
let _e424=global.twilight;
squall=mix(vec3f(0.18f,0.239f,0.324f),(_e421*0.43f),vec3(_e424));
let _e428=c_4;
let _e429=squall;
let _e430=wall_2;
let _e433=mask_1;
c_4=mix(_e428,_e429,vec3((_e430*(0.31f+(0.44f*_e433)))));
let _e439=global.stormBank;
let _e443=facing_2;
let _e447=h_2;
if(((_e439.w>0.01f)&&(_e443>0.05f))&&(_e447<0.41f)){
{
let _e451=global.stormBank;
let _e454=global.stormBank;
axis=vec2f(-(_e451.y),_e454.x);
let _e458=global.eye;
let _e460=v_7;
let _e462=global.stormBank;
let _e464=facing_2;
intersection=(_e458.xz+(_e460.xz*(_e462.z/_e464)));
let _e469=intersection;
let _e470=axis;
let _e474=h_2;
col=((dot(_e469,_e470)*0.0021f)+(_e474*0.32f));
let _e479=col;
let _e482=h_2;
let _e485=global.time;
let _e490=noise2_(vec2f((_e479*9f),((_e482*1.7f)+(_e485*0.017f))));
streak=_e490;
let _e493=col;
let _e494=global.time;
let _e498=noise2_(vec2f(_e493,(_e494*0.009f)));
let _e501=streak;
drift_1=((0.62f*_e498)+(0.38f*_e501));
let _e509=drift_1;
let _e512=h_2;
let _e517=facing_2;
veil=((1f-smoothstep(0.07f,(0.26f+(0.12f*_e509)),_e512))*smoothstep(0.05f,0.82f,_e517));
let _e521=c_4;
let _e522=haze_2;
let _e523=squall;
let _e527=global.stormBank;
let _e529=veil;
let _e533=drift_1;
c_4=mix(_e521,mix(_e522,_e523,vec3(0.53f)),vec3(((_e527.w*_e529)*(0.15f+(0.58f*_e533)))));
let _e539=global.light;
let _e543=global.light;
let _e548=global.weather;
if(((_e539.y>0.025f)&&(_e543.y<0.67f))&&(_e548.z<0.01f)){
{
let _e553=v_7;
let _e554=global.light;
ca= -(dot(_e553,_e554));
let _e562=ca;
arc=(vec3f(0.742f,0.754f,0.766f)-vec3(_e562));
let _e568=arc;
let _e570=arc;
bow=exp(((-9000f*_e568)*_e570));
let _e575=global.twilight;
let _e578=global.weather;
let _e584=global.stormBank;
let _e587=veil;
shine=((((1f-_e575)*(1f-(_e578.x*0.92f)))*_e584.w)*_e587);
let _e590=c_4;
let _e591=bow;
let _e592=shine;
let _e596=drift_1;
c_4=(_e590+((_e591*_e592)*(0.057f+(0.15f*_e596))));
}
}
}
}
let _e601=v_7;
let _e605=v_7;
star=((_e601.xy*480f)+vec2((_e605.z*162f)));
let _e612=star;
let _e622=textureSampleBias(grain_t,grain_s,((floor(_e612)+vec2(0.5f))/vec2(512f)),-5f);
spark=_e622.y;
let _e625=c_4;
let _e626=night;
let _e628=mask_1;
let _e633=spark;
let _e638=star;
c_4=(_e625+vec3((((_e626*(1f-_e628))*smoothstep(0.996f,1f,_e633))*(0.85f-(0.82f*length((fract(_e638)-vec2(0.5f))))))));
let _e649=c_4;
let _e655=global.fill;
let _e659=global.weather;
return mix(_e649,(vec3f(0.56f,0.655f,0.717f)*(vec3(0.42f)+_e655)),vec3((_e659.x*0.65f)));
}
fn environment(r_1:vec3f,roughness:f32,haze_3:vec3f)->vec3f{
var r_2:vec3f;
var roughness_1:f32;
var haze_4:vec3f;
var blur:f32;
var ground:vec3f;
var above:vec3f;
var strip:f32;
var key:f32;
var rim_1:f32;
var ridgeY:f32=0.065f;
var band:vec2f;
var reflection:vec3f;
r_2=r_1;
roughness_1=roughness;
haze_4=haze_3;
let _e177=roughness_1;
blur=(0.015f+(0.39f*_e177));
let _e181=global.fill;
ground=(_e181*vec3f(0.34f,0.36f,0.29f));
let _e188=haze_4;
let _e189=global.sky;
let _e192=r_2;
above=mix(_e188,_e189,vec3(smoothstep(0f,0.67f,_e192.y)));
let _e199=textureDimensions(grain_t,0i);
if(vec2i(_e199).x==1i){
{
let _e204=r_2;
strip=abs(dot(_e204,vec3f(0.89f,0.41f,-0.19f)));
let _e216=blur;
let _e218=strip;
key=(1f-smoothstep(0.055f,(0.075f+_e216),_e218));
let _e223=blur;
let _e226=r_2;
rim_1=smoothstep((0.89f-_e223),1f,_e226.y);
let _e230=ground;
let _e233=above;
let _e237=r_2;
let _e245=roughness_1;
let _e248=key;
let _e251=rim_1;
return(mix((_e230*0.55f),_e233,vec3((0.28f+(0.62f*max(0f,_e237.y)))))+((1f-_e245)*vec3(((1.28f*_e248)+(1.09f*_e251)))));
}
}
let _e259=global.detailLevel;
let _e262=global.ranges;
let _e267=r_2;
if(((_e259>0.5f)&&(_e262.w<1f))&&(abs(_e267.y)<0.74f)){
{
let _e273=r_2;
let _e275=r_2;
let _e283=textureSampleLevel(ridge_t,ridge_s,vec2f((atan2(_e273.x,_e275.z)/6.2831855f),0.5f),0f);
band=_e283.xy;
let _e286=band;
let _e290=ridgeY;
let _e291=global.ranges;
ridgeY=mix((_e286.x*1.3f),_e290,_e291.w);
let _e294=ground;
let _e296=global.sky;
let _e299=global.fill;
let _e301=band;
let _e308=r_2;
let _e312=global.ranges;
ground=mix(_e294,mix((0.52f*_e296),(0.73f*_e299),vec3(_e301.y)),vec3((smoothstep(-0.08f,0.15f,_e308.y)*(1f-_e312.w))));
}
}
let _e318=ground;
let _e319=above;
let _e320=ridgeY;
let _e321=blur;
let _e323=ridgeY;
let _e324=blur;
let _e326=r_2;
reflection=mix(_e318,_e319,vec3(smoothstep((_e320-_e321),(_e323+_e324),_e326.y)));
let _e332=reflection;
let _e333=global.fill;
let _e336=global.shelter;
return mix(_e332,(_e333*0.13f),vec3(_e336));
}
fn lake(v_8:vec3f,d_5:f32,haze_5:vec3f)->vec3f{
var v_9:vec3f;
var d_6:f32;
var haze_6:vec3f;
var q_8:vec2f;
var s:vec2f=vec2(0f);
var calm:f32;
var chop:f32;
var n:vec3f;
var r_3:vec3f;
var band_1:vec2f;
var line:f32;
var mount:f32;
var above_1:vec3f;
var clouds_1:f32;
var lit_1:vec3f;
var reflection_1:vec3f;
var nv:f32;
var f:f32;
var deep:vec3f=vec3f(0.012f,0.07f,0.11f);
var shallow:vec3f=vec3f(0.04f,0.2f,0.19f);
var body:vec3f;
var crest:f32;
var c_5:vec3f;
var h_3:vec3f;
var nh:f32;
var rough:f32;
var a2_:f32;
var lobe:f32;
var local_12:f32;
var lit_2:f32;
var glint:vec3f;
var spark_1:f32;
v_9=v_8;
d_6=d_5;
haze_6=haze_5;
let _e175=point_1;
q_8=_e175.xz;
let _e181=s;
let _e182=q_8;
let _e187=global.time;
let _e193=textureSample(grain_t,grain_s,((_e182*vec2f(0.011f,0.016f))+(_e187*vec2f(0.004f,0.006f))));
s=(_e181+((_e193.zw-vec2(0.5f))*1f));
let _e201=s;
let _e210=q_8;
let _e214=global.time;
let _e220=textureSample(grain_t,grain_s,(((mat2x2f(vec2f(0.8f,0.6f),vec2f(-0.6f,0.8f))*_e210)*0.031f)-(_e214*vec2f(0.011f,0.004f))));
s=(_e201+((_e220.zw-vec2(0.5f))*0.62f));
let _e231=d_6;
calm=(1f-smoothstep(40f,900f,_e231));
let _e235=global.ranges;
if(_e235.w<1f){
{
let _e239=s;
let _e248=q_8;
let _e252=global.time;
let _e259=textureSample(grain_t,grain_s,(((mat2x2f(vec2f(0.3f,-0.95f),vec2f(0.95f,0.3f))*_e248)*0.083f)+(_e252*vec2f(0.019f,-0.012f))));
let _e266=calm;
s=(_e239+(((_e259.zw-vec2(0.5f))*0.42f)*_e266));
let _e269=s;
let _e270=q_8;
let _e273=global.time;
let _e280=textureSample(grain_t,grain_s,((_e270*0.21f)+(_e273*vec2f(-0.031f,0.027f))));
let _e287=calm;
let _e289=calm;
s=(_e269+((((_e280.zw-vec2(0.5f))*0.26f)*_e287)*_e289));
}
}
let _e294=calm;
let _e298=global.weather;
chop=(mix(0.16f,0.62f,_e294)*(1f+(0.8f*_e298.w)));
let _e304=s;
let _e306=chop;
let _e309=s;
let _e311=chop;
n=normalize(vec3f((_e304.x*_e306),1f,(_e309.y*_e311)));
let _e316=v_9;
let _e317=n;
r_3=reflect(_e316,_e317);
let _e321=r_3;
r_3.y=abs(_e321.y);
let _e324=r_3;
let _e326=r_3;
let _e333=textureSample(ridge_t,ridge_s,vec2f((atan2(_e324.x,_e326.z)/6.2831855f),0.5f));
band_1=_e333.xy;
let _e336=band_1;
line=(_e336.x*1.3f);
let _e344=line;
let _e345=r_3;
mount=smoothstep(-0.03f,0.03f,(_e344-_e345.y));
let _e350=haze_6;
let _e351=global.sky;
let _e356=r_3;
above_1=mix(_e350,(_e351*0.92f),vec3(smoothstep(0f,0.55f,_e356.y)));
let _e362=global.detailLevel;
let _e365=global.ranges;
if((_e362>0.5f)&&(_e365.w<1f)){
{
let _e372=point_1;
let _e373=r_3;
let _e374=cloudUV(_e372,_e373);
let _e375=cloudCover(_e374);
clouds_1=smoothstep(0.45f,0.66f,_e375);
let _e383=global.fill;
let _e389=global.glow;
lit_1=mix((vec3f(0.62f,0.67f,0.74f)*(vec3(0.5f)+(_e383*0.6f))),(_e389*0.95f),vec3(0.35f));
let _e396=above_1;
let _e397=lit_1;
let _e398=clouds_1;
let _e400=mount;
let _e405=r_3;
let _e410=global.ranges;
above_1=mix(_e396,_e397,vec3((((_e398*(1f-_e400))*smoothstep(0.04f,0.3f,_e405.y))*(1f-_e410.w))));
}
}
let _e416=above_1;
let _e417=global.sky;
let _e420=global.fill;
let _e423=band_1;
let _e429=mount;
reflection_1=mix(_e416,(mix((_e417*0.5f),(_e420*0.8f),vec3(_e423.y))*0.85f),vec3(_e429));
let _e433=reflection_1;
let _e436=global.front;
let _e441=r_3;
let _e443=global.stormBank;
reflection_1=(_e433*(1f-((0.27f*_e436)*smoothstep(-0.2f,0.75f,dot(_e441.xz,_e443.xy)))));
let _e450=v_9;
let _e452=n;
nv=clamp(dot(-(_e450),_e452),0f,1f);
let _e461=nv;
f=(0.02f+(0.98f*pow((1f-_e461),5f)));
let _e478=shallow;
let _e479=deep;
let _e482=d_6;
let _e486=global.fill;
let _e489=global.beam;
let _e492=global.light;
body=(mix(_e478,_e479,vec3(smoothstep(8f,140f,_e482)))*((_e486*0.9f)+((_e489*0.55f)*max(_e492.y,0f))));
let _e501=s;
let _e503=global.light;
let _e506=s;
let _e508=global.light;
let _e513=calm;
crest=(max(0f,((_e501.x*_e503.x)+(_e506.y*_e508.z)))*_e513);
let _e516=body;
let _e521=crest;
let _e523=global.beam;
body=(_e516+(((vec3f(0.02f,0.09f,0.07f)*_e521)*_e523)*0.6f));
let _e528=body;
let _e529=reflection_1;
let _e530=f;
c_5=mix(_e528,_e529,vec3(_e530));
let _e534=global.light;
let _e535=v_9;
h_3=normalize((_e534-_e535));
let _e539=n;
let _e540=h_3;
nh=max(dot(_e539,_e540),0f);
let _e547=calm;
let _e551=global.weather;
rough=(mix(0.05f,0.16f,_e547)*(1f+(0.6f*_e551.w)));
let _e557=rough;
let _e558=rough;
let _e560=rough;
let _e562=rough;
a2_=(((_e557*_e558)*_e560)*_e562);
let _e565=a2_;
let _e567=nh;
let _e568=nh;
let _e570=a2_;
let _e576=sq((((_e567*_e568)*(_e570-1f))+1f));
lobe=(_e565/(3.14159f*_e576));
let _e580=global.light;
if(max(_e580.y,0f)>0f){
local_12=1f;
}
else{
local_12=0f;
}
let _e589=local_12;
lit_2=_e589;
let _e591=global.glow;
let _e592=lobe;
let _e594=f;
let _e600=global.weather;
let _e605=lit_2;
glint=(((((_e591*_e592)*_e594)*0.25f)*(1f-(0.9f*_e600.x)))*_e605);
let _e608=q_8;
let _e611=global.time;
let _e618=textureSample(grain_t,grain_s,((_e608*0.9f)+(_e611*vec2f(0.05f,-0.03f))));
spark_1=_e618.y;
let _e621=glint;
let _e622=global.glow;
let _e625=spark_1;
let _e628=nh;
let _e634=calm;
let _e636=lit_2;
glint=(_e621+(((((_e622*smoothstep(0.93f,0.99f,_e625))*pow(_e628,300f))*3f)*_e634)*_e636));
let _e639=c_5;
let _e640=glint;
return(_e639+_e640);
}
fn mineral(ice:f32,wet:f32,grit:f32)->vec2f{
var ice_1:f32;
var wet_1:f32;
var grit_1:f32;
var rough_1:f32;
ice_1=ice;
wet_1=wet;
grit_1=grit;
let _e177=grit_1;
let _e181=ice_1;
rough_1=mix((0.56f+(0.28f*_e177)),0.76f,_e181);
let _e184=rough_1;
let _e187=grit_1;
let _e190=wet_1;
let _e194=ice_1;
let _e197=wet_1;
return vec2f(mix(_e184,(0.21f+(0.18f*_e187)),_e190),mix(mix(0.041f,0.018f,_e194),0.02f,_e197));
}
fn land(normal:ptr<function,vec3f>,d_7:f32,material:ptr<function,vec2f>)->vec3f{
var d_8:f32;
var fields:f32;
var cropTone:f32;
var pos_2:vec2f;
var y_1:f32;
var outcrop:vec2f;
var face:vec2f;
var broad_1:vec4f;
var mid:vec4f;
var fine:f32;
var closeup:vec4f=vec4(0.5f);
var turf:vec4f=vec4(0.5f);
var speckle:f32=0.5f;
var mixin:f32;
var grass:vec3f;
var dry:f32;
var tussock:f32;
var trees:f32;
var farm:vec2f;
var edge:vec2f;
var furrow:f32;
var head:f32;
var row:f32;
var crop:vec3f;
var openField:f32;
var dune:f32;
var sand:vec3f;
var flecks:f32;
var meadow:f32;
var nearBlades:f32;
var v_10:vec3f;
var look:vec2f;
var a0_:vec2f=vec2f(1f,0f);
var a1_:vec2f=vec2f(0.7071f,0.7071f);
var a2_1:vec2f=vec2f(0f,1f);
var a3_:vec2f=vec2f(-0.7071f,0.7071f);
var w:vec4f;
var k_1:vec2f=vec2f(0.032f,0.13f);
var s0_:f32;
var s1_:f32;
var s2_:f32;
var s3_:f32;
var blade:f32;
var view:vec3f;
var across_1:f32;
var back:f32;
var steep:f32;
var cliff:f32;
var strata:vec4f;
var crease:f32;
var fracture:f32;
var bed:f32;
var seam:f32;
var gully:f32;
var stone:vec3f;
var seep:f32;
var c_6:vec3f;
var line_1:f32;
var drift_2:f32;
var ice_2:vec3f;
var nearSnow:f32;
var ridge:f32;
var crust:f32;
var edgeDist:f32;
var thaw:f32;
var grit_2:vec3f;
var snow:f32;
var grainSlope:vec2f;
var rockSlope:vec2f;
var slope:vec3f;
var damp:f32;
d_8=d_7;
(*material)=vec2f(0.94f,0.03f);
let _e176=tint_1;
let _e181=point_1;
fields=(_e176.y*(1f-smoothstep(960f,1240f,_e181.y)));
let _e187=uv_1;
cropTone=clamp(_e187.x,0f,1f);
let _e193=point_1;
pos_2=_e193.xz;
let _e196=point_1;
y_1=_e196.y;
let _e199=pos_2;
let _e203=y_1;
outcrop=(_e199+(vec2f(0.38f,0.75f)*_e203));
let _e208=pos_2;
let _e212=pos_2;
let _e216=y_1;
let _e218=pos_2;
let _e223=pos_2;
face=vec2f(((0.88f*_e208.x)-(0.47f*_e212.y)),((_e216+(0.18f*_e218.y))+(0.21f*_e223.x)));
let _e229=outcrop;
let _e232=textureSample(grain_t,grain_s,(_e229*0.00138f));
broad_1=_e232;
let _e234=outcrop;
let _e241=broad_1;
let _e247=textureSample(grain_t,grain_s,((_e234*0.0097f)+((vec2f(1f,-0.23f)*_e241.x)*0.22f)));
mid=_e247;
let _e250=global.ranges;
let _e254=d_8;
fine=(1f-(_e250.y*smoothstep(16f,46f,_e254)));
let _e267=fine;
if(_e267>0f){
{
let _e270=closeup;
let _e271=pos_2;
let _e274=textureSample(grain_t,grain_s,(_e271*0.079f));
let _e275=fine;
closeup=mix(_e270,_e274,vec4(_e275));
let _e278=turf;
let _e279=pos_2;
let _e284=textureSampleBias(grain_t,grain_s,(_e279*0.022f),-0.51f);
let _e285=fine;
turf=mix(_e278,_e284,vec4(_e285));
let _e289=pos_2;
let _e292=textureSample(grain_t,grain_s,(_e289*0.151f));
let _e294=fine;
speckle=mix(0.5f,_e292.y,_e294);
}
}
let _e297=broad_1;
let _e301=mid;
let _e306=closeup;
mixin=(((0.47f*_e297.x)+(0.32f*_e301.x))+(0.21f*_e306.x));
let _e321=mixin;
grass=mix(vec3f(0.075f,0.168f,0.055f),vec3f(0.27f,0.355f,0.12f),vec3(smoothstep(0.2f,0.8f,_e321)));
let _e329=mid;
let _e333=broad_1;
let _e339=tint_1;
dry=(smoothstep(0.52f,0.8f,((0.6f*_e329.y)+(0.4f*_e333.y)))*(1f-_e339.y));
let _e344=grass;
let _e349=dry;
grass=mix(_e344,vec3f(0.4f,0.38f,0.22f),vec3((_e349*0.6f)));
let _e354=grass;
let _e355=grass;
let _e363=mid;
grass=mix(_e354,(_e355*vec3f(0.84f,0.98f,0.9f)),vec3((smoothstep(0.55f,0.25f,_e363.y)*0.6f)));
let _e372=turf;
tussock=smoothstep(0.55f,0.78f,_e372.x);
let _e376=grass;
let _e379=tussock;
let _e381=fine;
grass=(_e376*(1f-((0.22f*_e379)*_e381)));
let _e387=d_8;
let _e389=tint_1;
trees=(smoothstep(26f,146f,_e387)*_e389.x);
let _e393=grass;
let _e399=mid;
let _e405=trees;
grass=mix(_e393,(vec3f(0.06f,0.19f,0.138f)*(0.65f+(_e399.x*0.73f))),vec3(_e405));
let _e408=grass;
let _e415=y_1;
grass=mix(_e408,vec3f(0.526f,0.485f,0.274f),vec3(smoothstep(535f,1220f,_e415)));
let _e419=pos_2;
let _e424=pos_2;
farm=vec2f(dot(_e419,vec2f(0.866f,0.5f)),dot(_e424,vec2f(-0.5f,0.866f)));
let _e432=farm;
edge=fract((_e432/vec2f(132f,88f)));
let _e439=farm;
let _e441=farm;
let _e444=cropTone;
furrow=(mix(_e439.x,_e441.y,step(0.5f,_e444))*5.3f);
let _e450=edge;
let _e453=edge;
let _e459=edge;
let _e462=edge;
head=min((min(_e450.x,(1f-_e453.x))*132f),(min(_e459.y,(1f-_e462.y))*88f));
let _e472=furrow;
let _e478=head;
let _e484=furrow;
let _e485=fwidth(_e484);
row=(((0.5f+(0.5f*cos(_e472)))*smoothstep(0.7f,2.6f,_e478))*(1f-smoothstep(0.9f,3f,_e485)));
let _e498=cropTone;
crop=mix(vec3f(0.196f,0.395f,0.103f),vec3f(0.835f,0.657f,0.28f),vec3(_e498));
let _e502=crop;
let _e505=mid;
let _e510=row;
let _e514=closeup;
crop=(_e502*(((0.59f+(0.4f*_e505.x))+(0.14f*_e510))+(0.22f*_e514.x)));
let _e523=crop;
let _e526=edge;
let _e528=edge;
crop=mix(vec3f(0.181f,0.289f,0.099f),_e523,vec3(smoothstep(0.011f,0.049f,min(_e526.x,_e528.y))));
let _e534=grass;
let _e535=crop;
let _e536=fields;
grass=mix(_e534,_e535,vec3((_e536*0.87f)));
let _e542=tint_1;
let _e548=d_8;
let _e555=y_1;
openField=(((1f-_e542.x)*(1f-smoothstep(60f,205f,_e548)))*(1f-smoothstep(860f,1340f,_e555)));
let _e560=grass;
let _e562=global.weather;
let _e564=pos_2;
let _e565=gust(_e564);
let _e567=openField;
let _e571=tint_1;
grass=(_e560*(1f+(((_e562.w*_e565)*_e567)*(0.11f+(0.08f*_e571.y)))));
let _e578=farm;
let _e583=farm;
let _e590=closeup;
dune=sin((((_e578.x*13f)+(2f*sin((_e583.y*1.6f))))+(_e590.x*5f)));
let _e603=mid;
let _e608=dune;
let _e613=d_8;
sand=(vec3f(0.897f,0.753f,0.516f)*((0.84f+(0.31f*_e603.x))+((0.037f*_e608)*(1f-smoothstep(5f,55f,_e613)))));
let _e620=grass;
let _e621=sand;
let _e622=tint_1;
grass=mix(_e620,_e621,vec3(_e622.z));
let _e628=turf;
let _e633=closeup;
let _e638=tint_1;
flecks=((smoothstep(0.69f,0.825f,_e628.y)*smoothstep(0.495f,0.65f,_e633.x))*(1f-_e638.z));
let _e643=grass;
let _e646=closeup;
let _e651=speckle;
let _e655=turf;
grass=(_e643*(((0.53f+(0.35f*_e646.x))+(0.18f*_e651))+(0.46f*_e655.y)));
let _e661=tint_1;
let _e665=trees;
let _e669=fields;
meadow=(((1f-_e661.z)*(1f-_e665))*(1f-(_e669*0.6f)));
let _e678=d_8;
let _e681=meadow;
let _e683=fine;
nearBlades=(((1f-smoothstep(6f,38f,_e678))*_e681)*_e683);
let _e686=nearBlades;
if(_e686>0.01f){
{
let _e689=point_1;
let _e690=global.eye;
v_10=normalize((_e689-_e690));
let _e694=v_10;
look=normalize((_e694.xz+vec2(0.0001f)));
let _e718=look;
let _e719=a0_;
let _e721=look;
let _e722=a1_;
let _e724=look;
let _e725=a2_1;
let _e727=look;
let _e728=a3_;
w=pow(abs(vec4f(dot(_e718,_e719),dot(_e721,_e722),dot(_e724,_e725),dot(_e727,_e728))),vec4(10f));
let _e736=w;
let _e737=w;
let _e739=w;
let _e742=w;
let _e745=w;
w=(_e736/vec4((((_e737.x+_e739.y)+_e742.z)+_e745.w)));
let _e754=pos_2;
let _e755=a0_;
let _e757=pos_2;
let _e758=a0_;
let _e761=a0_;
let _e766=k_1;
let _e768=textureSample(grain_t,grain_s,(vec2f(dot(_e754,_e755),dot(_e757,vec2f(-(_e758.y),_e761.x)))*_e766));
s0_=_e768.y;
let _e771=pos_2;
let _e772=a1_;
let _e774=pos_2;
let _e775=a1_;
let _e778=a1_;
let _e783=k_1;
let _e788=textureSample(grain_t,grain_s,((vec2f(dot(_e771,_e772),dot(_e774,vec2f(-(_e775.y),_e778.x)))*_e783)+vec2(0.37f)));
s1_=_e788.y;
let _e791=pos_2;
let _e792=a2_1;
let _e794=pos_2;
let _e795=a2_1;
let _e798=a2_1;
let _e803=k_1;
let _e808=textureSample(grain_t,grain_s,((vec2f(dot(_e791,_e792),dot(_e794,vec2f(-(_e795.y),_e798.x)))*_e803)+vec2(0.71f)));
s2_=_e808.y;
let _e811=pos_2;
let _e812=a3_;
let _e814=pos_2;
let _e815=a3_;
let _e818=a3_;
let _e823=k_1;
let _e828=textureSample(grain_t,grain_s,((vec2f(dot(_e811,_e812),dot(_e814,vec2f(-(_e815.y),_e818.x)))*_e823)+vec2(0.19f)));
s3_=_e828.y;
let _e831=w;
let _e832=s0_;
let _e833=s1_;
let _e834=s2_;
let _e835=s3_;
blade=dot(_e831,vec4f(_e832,_e833,_e834,_e835));
let _e839=grass;
let _e841=nearBlades;
let _e845=blade;
let _e852=blade;
grass=(_e839*(1f+(_e841*((0.9f*smoothstep(0.35f,0.95f,_e845))-(0.42f*(1f-smoothstep(0.05f,0.4f,_e852)))))));
}
}
let _e860=point_1;
let _e861=global.eye;
view=normalize((_e860-_e861));
let _e868=view;
across_1=(1f-smoothstep(0.05f,0.55f,abs(_e868.y)));
let _e874=grass;
let _e880=grass;
let _e886=across_1;
let _e887=meadow;
let _e890=meadow;
grass=mix((_e874*vec3f(0.86f,0.85f,0.8f)),(_e880*vec3f(1.08f,1.1f,0.94f)),vec3(((_e886*_e887)+((1f-_e890)*0.5f))));
let _e897=view;
let _e898=global.light;
let _e904=meadow;
let _e909=d_8;
back=((pow(max(dot(_e897,_e898),0f),4f)*_e904)*(1f-smoothstep(40f,260f,_e909)));
let _e914=grass;
let _e917=back;
grass=(_e914*(vec3(1f)+((0.55f*_e917)*vec3f(0.9f,1f,0.55f))));
let _e927=grass;
let _e933=flecks;
grass=mix(_e927,vec3f(0.78f,0.66f,0.42f),vec3((0.55f*_e933)));
let _e938=(*normal);
steep=(1f-_e938.y);
let _e944=steep;
let _e946=mixin;
let _e953=y_1;
cliff=smoothstep(0.055f,0.3f,((_e944+(0.27f*(_e946-0.58f)))+(smoothstep(425f,1310f,_e953)*0.17f)));
let _e960=face;
let _e966=mid;
let _e971=textureSample(grain_t,grain_s,((_e960*vec2f(0.0046f,0.0021f))+vec2((0.079f*_e966.x))));
strata=_e971;
let _e973=strata;
crease=abs((_e973.x-0.48f));
let _e980=strata;
let _e984=mid;
fracture=((0.68f*_e980.x)+(0.32f*_e984.x));
let _e989=face;
let _e994=mid;
let _e999=broad_1;
bed=(((_e989.y*0.34f)+(2.72f*_e994.x))+(6.25f*_e999.x));
let _e1007=bed;
let _e1017=bed;
let _e1018=fwidth(_e1017);
seam=((1f-smoothstep(0.016f,0.085f,abs((fract(_e1007)-0.5f))))*(1f-smoothstep(0.13f,0.56f,_e1018)));
let _e1026=uv_1;
gully=smoothstep(0.02f,0.32f,(1f-_e1026.y));
let _e1041=fracture;
stone=mix(vec3f(0.098f,0.121f,0.171f),vec3f(0.658f,0.597f,0.534f),vec3(smoothstep(0.22f,0.76f,_e1041)));
let _e1046=stone;
let _e1051=crease;
let _e1056=closeup;
stone=(_e1046*((0.66f+(0.36f*smoothstep(0.008f,0.082f,_e1051)))+(0.25f*(_e1056.x-0.39f))));
let _e1063=stone;
let _e1064=stone;
let _e1070=tint_1;
stone=mix(_e1063,(_e1064*vec3f(1.37f,0.83f,0.59f)),vec3(_e1070.z));
let _e1074=gully;
let _e1077=steep;
let _e1083=fracture;
seep=((_e1074*smoothstep(0.18f,0.62f,_e1077))*(1f-smoothstep(0.31f,0.5f,_e1083)));
let _e1088=stone;
let _e1091=seam;
let _e1094=seep;
let _e1097=global.roadFilm;
stone=(_e1088*((1f-(0.31f*_e1091))-(_e1094*(0.12f+(0.28f*_e1097.x)))));
let _e1104=grass;
let _e1105=stone;
let _e1106=cliff;
c_6=mix(_e1104,_e1105,vec3(_e1106));
let _e1110=c_6;
let _e1111=stone;
let _e1117=uv_1;
c_6=mix(_e1110,(_e1111*vec3f(0.66f,0.57f,0.56f)),vec3(max(-(_e1117.x),0f)));
let _e1128=c_6;
let _e1131=y_1;
c_6=mix(vec3f(0.71f,0.66f,0.47f),_e1128,vec3(smoothstep(1f,6f,_e1131)));
let _e1135=y_1;
let _e1136=global.snowRise;
let _e1142=broad_1;
let _e1149=fracture;
let _e1156=steep;
line_1=((((min((_e1135-_e1136),2290f)-1490f)+((_e1142.x-0.5f)*1080f))+((_e1149-0.5f)*785f))-(3340f*_e1156));
let _e1160=line_1;
let _e1162=gully;
let _e1165=(*normal);
line_1=(_e1160+((310f*_e1162)-(225f*_e1165.z)));
let _e1173=mid;
let _e1177=broad_1;
let _e1182=closeup;
drift_2=smoothstep(0.19f,0.67f,(((0.6f*_e1173.x)+(0.25f*_e1177.x))+(0.15f*_e1182.x)));
let _e1196=drift_2;
ice_2=mix(vec3f(0.438f,0.576f,0.749f),vec3f(0.842f,0.889f,0.945f),vec3(_e1196));
let _e1203=d_8;
nearSnow=(1f-smoothstep(24f,112f,_e1203));
let _e1207=closeup;
let _e1212=global.light;
ridge=dot((_e1207.zw-vec2(0.5f)),_e1212.xz);
let _e1217=closeup;
let _e1223=turf;
let _e1230=speckle;
let _e1236=ridge;
crust=((((0.22f*(_e1217.x-0.5f))+(0.19f*(_e1223.y-0.5f)))+(0.16f*(_e1230-0.5f)))+(0.38f*_e1236));
let _e1240=ice_2;
let _e1242=nearSnow;
let _e1243=crust;
ice_2=(_e1240*(1f+(_e1242*_e1243)));
let _e1247=kind_1;
if(_e1247==3i){
{
let _e1250=uv_1;
let _e1253=closeup;
let _e1260=turf;
let _e1267=mid;
edgeDist=(((_e1250.x+(1.7f*(_e1253.x-0.5f)))+(0.63f*(_e1260.y-0.5f)))+(2.7f*(_e1267.x-0.5f)));
let _e1277=edgeDist;
let _e1282=y_1;
let _e1283=global.snowRise;
thaw=((1f-smoothstep(4.2f,7.35f,_e1277))*smoothstep(1360f,1510f,(_e1282-_e1283)));
let _e1294=speckle;
let _e1298=turf;
let _e1303=closeup;
grit_2=(vec3f(0.34f,0.309f,0.281f)*(((0.26f+(0.58f*_e1294))+(0.91f*_e1298.y))+(0.25f*_e1303.x)));
let _e1309=ice_2;
let _e1310=grit_2;
let _e1311=thaw;
let _e1316=turf;
let _e1319=speckle;
ice_2=mix(_e1309,_e1310,vec3((_e1311*(0.28f+(0.62f*smoothstep(0.29f,0.69f,(_e1316.y+(0.25f*(_e1319-0.5f)))))))));
}
}
let _e1333=line_1;
snow=smoothstep(-104f,215f,_e1333);
let _e1336=c_6;
let _e1337=ice_2;
let _e1338=snow;
c_6=mix(_e1336,_e1337,vec3(_e1338));
let _e1341=mid;
grainSlope=(_e1341.zw-vec2(0.5f));
let _e1347=strata;
rockSlope=(_e1347.zw-vec2(0.5f));
let _e1353=grainSlope;
let _e1356=grainSlope;
let _e1366=rockSlope;
let _e1373=rockSlope;
let _e1377=cliff;
slope=mix((vec3f(_e1353.x,0f,_e1356.y)*0.36f),((vec3f(0.88f,0f,-0.47f)*_e1366.x)+(vec3f(0.21f,1f,0.18f)*_e1373.y)),vec3(_e1377));
let _e1381=slope;
let _e1384=snow;
slope=(_e1381*(1f-(0.58f*_e1384)));
let _e1388=(*normal);
let _e1389=slope;
let _e1391=(*normal);
let _e1392=slope;
let _e1393=(*normal);
(*normal)=normalize(((_e1388-_e1389)+(_e1391*dot(_e1392,_e1393))));
let _e1398=global.roadFilm;
let _e1401=snow;
let _e1406=gully;
let _e1410=seam;
let _e1415=fracture;
damp=((_e1398.x*(1f-_e1401))*clamp((((0.5f+(0.51f*_e1406))+(0.3f*_e1410))+(0.45f*(0.5f-_e1415))),0f,1f));
let _e1424=(*material);
let _e1425=snow;
let _e1426=damp;
let _e1427=fracture;
let _e1428=mineral(_e1425,_e1426,_e1427);
let _e1429=cliff;
let _e1430=snow;
(*material)=mix(_e1424,_e1428,vec2(max(_e1429,_e1430)));
let _e1434=c_6;
let _e1435=uv_1;
let _e1440=mid;
let _e1446=damp;
let _e1449=cliff;
return(((_e1434*_e1435.y)*(0.81f+(0.36f*_e1440.x)))*(1f-(_e1446*(0.12f+(0.22f*_e1449)))));
}
fn band_2(pos_3:f32,radius_1:f32,aa_1:f32)->f32{
var pos_4:f32;
var radius_2:f32;
var aa_2:f32;
pos_4=pos_3;
radius_2=radius_1;
aa_2=aa_1;
let _e176=radius_2;
let _e177=aa_2;
let _e179=radius_2;
let _e180=aa_2;
let _e182=pos_4;
let _e187=radius_2;
let _e188=aa_2;
return((1f-smoothstep((_e176-_e177),(_e179+_e180),abs(_e182)))*min(1f,(_e187/_e188)));
}
fn repeatPaint(metres:f32,period:f32,duty:f32,aa_3:f32)->f32{
var metres_1:f32;
var period_1:f32;
var duty_1:f32;
var aa_4:f32;
var t_3:f32;
var blur_1:f32;
metres_1=metres;
period_1=period;
duty_1=duty;
aa_4=aa_3;
let _e177=metres_1;
let _e178=period_1;
t_3=abs((fract((_e177/_e178))-0.5f));
let _e186=aa_4;
let _e187=period_1;
blur_1=min(0.5f,(_e186/_e187));
let _e193=duty_1;
let _e195=blur_1;
let _e198=duty_1;
let _e200=blur_1;
let _e202=t_3;
let _e205=duty_1;
let _e208=blur_1;
return mix((1f-smoothstep(((0.5f*_e193)-_e195),((0.5f*_e198)+_e200),_e202)),_e205,smoothstep(0.12f,0.48f,_e208));
}
fn asphalt(v_11:vec3f,normal_1:vec3f,worn:ptr<function,f32>)->vec3f{
var v_12:vec3f;
var normal_2:vec3f;
var g:vec4f;
var fine_1:vec4f;
var repair:f32;
var sharedRoad:vec3f;
var x_3:f32;
var line_2:f32;
var edge_1:f32;
var guide:f32;
var ink:f32;
var x_4:f32;
var stone_1:vec4f;
var aggregate:vec4f;
var patches:f32;
var coarse:f32;
var c_7:vec3f;
var rut:f32;
var cut:f32;
var fade_1:f32;
var width:f32;
var bitumen:f32;
var seal:f32;
var drip:f32;
var micro:vec3f;
var w_1:f32;
var along:f32;
var style:i32;
var dist:f32;
var village:bool;
var yellow:bool;
var paired:bool;
var paint:f32;
var ivory:vec3f=vec3f(0.942f,0.94f,0.883f);
var local_13:f32;
var shoulder:f32;
var local_14:f32;
var local_15:f32;
var centre_1:f32;
var local_16:f32;
var duty_2:f32;
var warning:f32=0f;
var side:f32;
var aa_5:f32;
var d_9:f32;
var outline:f32;
var triangle:f32;
var giveWay:f32;
var lane:f32;
var local_17:vec3f;
var stud:f32;
var gravel:f32;
v_12=v_11;
normal_2=normal_1;
(*worn)=0f;
let _e175=kind_1;
if(_e175==39i){
{
let _e178=point_1;
let _e182=textureSample(grain_t,grain_s,(_e178.xz*0.051f));
g=_e182;
let _e184=point_1;
let _e188=textureSample(grain_t,grain_s,(_e184.xz*0.17f));
fine_1=_e188;
let _e190=point_1;
let _e194=noise2_((_e190.xz*0.011f));
repair=_e194;
let _e204=g;
let _e208=g;
let _e213=repair;
sharedRoad=mix(vec3f(0.15f,0.155f,0.165f),vec3f(0.405f,0.4f,0.392f),vec3((((_e204.x*0.4f)+(_e208.y*0.42f))+(_e213*0.18f))));
let _e220=sharedRoad;
let _e222=fine_1;
sharedRoad=(_e220+vec3((0.075f*(_e222.y-0.5f))));
let _e229=sharedRoad;
let _e234=repair;
sharedRoad=(_e229*(1f-(0.12f*smoothstep(0.55f,0.62f,_e234))));
let _e239=uv_1;
x_3=abs(_e239.x);
let _e243=x_3;
let _e248=uv_1;
let _e250=fwidth(_e248.x);
let _e254=band_2((_e243-3.54f),0.079f,max(0.008f,(_e250*0.58f)));
line_2=_e254;
let _e258=tint_1;
edge_1=smoothstep(1f,8f,abs(_e258.z));
let _e263=tint_1;
let _e267=tint_1;
let _e269=fwidth(_e267.y);
let _e273=band_2(_e263.y,0.072f,max(0.008f,(_e269*0.58f)));
guide=_e273;
let _e275=guide;
let _e276=tint_1;
let _e281=tint_1;
let _e283=fwidth(_e281.z);
let _e287=repeatPaint(_e276.z,5.5f,0.41f,max(0.008f,(_e283*0.55f)));
guide=(_e275*_e287);
let _e289=line_2;
let _e290=edge_1;
let _e292=guide;
let _e295=tint_1;
ink=max((_e289*_e290),(_e292*smoothstep(25f,32f,_e295.z)));
let _e301=sharedRoad;
let _e306=ink;
let _e309=g;
sharedRoad=mix(_e301,vec3f(0.942f,0.94f,0.883f),vec3((_e306*(0.61f+(0.38f*_e309.y)))));
let _e316=sharedRoad;
let _e323=g;
let _e328=edge_1;
let _e331=x_3;
let _e333=g;
return mix(_e316,(vec3f(0.55f,0.5f,0.44f)*(0.64f+(0.71f*_e323.y))),vec3((_e328*smoothstep(3.92f,4.04f,(_e331+(0.17f*(_e333.x-0.5f)))))));
}
}
let _e343=uv_1;
x_4=abs(_e343.x);
let _e347=uv_1;
let _e350=textureSample(grain_t,grain_s,(_e347*0.051f));
stone_1=_e350;
let _e352=uv_1;
let _e355=textureSample(grain_t,grain_s,(_e352*0.17f));
aggregate=_e355;
let _e357=uv_1;
let _e362=point_1;
let _e367=noise2_(((_e357*vec2f(0.127f,0.0083f))+(_e362.xz*0.0019f)));
patches=_e367;
let _e369=stone_1;
let _e373=stone_1;
let _e378=patches;
coarse=(((_e369.y*0.47f)+(_e373.x*0.27f))+(_e378*0.26f));
let _e391=coarse;
c_7=mix(vec3f(0.15f,0.155f,0.165f),vec3f(0.405f,0.4f,0.392f),vec3(_e391));
let _e395=x_4;
let _e399=patches;
rut=(abs(((_e395-1.84f)+(0.13f*(_e399-0.5f))))-0.755f);
let _e410=rut;
let _e411=sq(_e410);
(*worn)=exp((-8f*_e411));
let _e414=patches;
let _e416=stone_1;
let _e423=aggregate;
cut=(((_e414+(0.044f*(_e416.x-0.5f)))+(0.014f*(_e423.x-0.5f)))-0.59f);
let _e434=tint_1;
let _e441=uv_1;
let _e443=fwidth(_e441.y);
fade_1=(smoothstep(5f,18f,abs(_e434.z))*(1f-smoothstep(0.07f,0.32f,_e443)));
let _e450=cut;
let _e451=fwidth(_e450);
width=max(0.009f,(0.55f*_e451));
let _e455=width;
let _e457=width;
let _e458=cut;
bitumen=smoothstep(-(_e455),_e457,_e458);
let _e461=cut;
let _e463=width;
let _e464=band_2(_e461,0.008f,_e463);
seal=_e464;
let _e466=c_7;
let _e468=fade_1;
let _e469=bitumen;
let _e472=aggregate;
let _e478=seal;
let _e484=(*worn);
c_7=(_e466*(1f-((_e468*((_e469*(0.105f+(0.066f*_e472.x)))+(0.14f*_e478)))*(1f-(0.45f*_e484)))));
let _e490=c_7;
let _e492=(*worn);
let _e497=x_4;
let _e503=aggregate;
c_7=(_e490+vec3((((0.027f*_e492)-(0.018f*exp((-24f*_e497))))+(0.082f*(_e503.y-0.5f)))));
let _e513=x_4;
let _e516=sq((_e513-1.84f));
let _e521=uv_1;
let _e526=noise2_((_e521*vec2f(0.9f,0.06f)));
drip=(exp((-7f*_e516))*(0.55f+(0.45f*_e526)));
let _e531=c_7;
let _e534=drip;
c_7=(_e531*(1f-(0.15f*_e534)));
let _e538=normal_2;
let _e539=stone_1;
let _e544=stone_1;
micro=normalize((_e538+(vec3f((_e539.z-0.5f),0f,(_e544.w-0.5f))*0.29f)));
let _e554=c_7;
let _e560=v_12;
let _e561=micro;
let _e563=global.light;
let _e571=(*worn);
c_7=(_e554+((vec3f(0.88f,0.908f,0.984f)*pow(max(0f,dot(reflect(_e560,_e561),_e563)),23f))*(0.056f+(0.063f*_e571))));
let _e577=uv_1;
let _e579=fwidth(_e577.x);
w_1=max(0.008f,(_e579*0.58f));
let _e585=uv_1;
let _e587=fwidth(_e585.y);
along=max(0.008f,(_e587*0.55f));
let _e592=tint_1;
style=i32((_e592.y+0.5f));
let _e598=tint_1;
dist=abs(_e598.z);
let _e602=style;
village=(_e602==4i);
let _e606=style;
yellow=(_e606==1i);
let _e610=yellow;
let _e611=style;
paired=(_e610||(_e611==5i));
let _e618=stone_1;
let _e623=aggregate;
let _e630=aggregate;
paint=clamp((((0.61f+(0.4f*_e618.y))+(0.22f*_e623.y))-(0.46f*smoothstep(0.72f,0.92f,_e630.x))),0f,1f);
let _e644=x_4;
let _e647=village;
if _e647{
local_13=0.056f;
}
else{
local_13=0.079f;
}
let _e651=local_13;
let _e652=w_1;
let _e653=band_2((_e644-3.54f),_e651,_e652);
shoulder=_e653;
let _e655=village;
if _e655{
let _e656=shoulder;
let _e657=uv_1;
let _e661=along;
let _e662=repeatPaint(_e657.y,4f,0.57f,_e661);
shoulder=(_e656*_e662);
}
let _e664=paired;
if _e664{
let _e665=x_4;
local_14=(_e665-0.125f);
}
else{
let _e668=x_4;
local_14=_e668;
}
let _e670=local_14;
let _e671=paired;
if _e671{
local_15=0.057f;
}
else{
local_15=0.069f;
}
let _e675=local_15;
let _e676=w_1;
let _e677=band_2(_e670,_e675,_e676);
centre_1=_e677;
let _e679=village;
if _e679{
centre_1=0f;
}
else{
let _e681=style;
let _e684=style;
if((_e681==0i)||(_e684==3i)){
{
let _e688=style;
if(_e688==3i){
local_16=0.66f;
}
else{
local_16=0.33f;
}
let _e694=local_16;
duty_2=_e694;
let _e696=centre_1;
let _e698=uv_1;
let _e701=duty_2;
let _e702=along;
let _e703=repeatPaint(_e698.y,9f,_e701,_e702);
let _e706=dist;
centre_1=(_e696*mix(1f,_e703,smoothstep(22f,39f,_e706)));
}
}
}
let _e712=dist;
if(_e712<38f){
{
let _e715=uv_1;
let _e717=tint_1;
side=(_e715.x*sign(_e717.z));
let _e722=along;
aa_5=min(_e722,0.35f);
let _e726=dist;
d_9=(_e726-10f);
let _e730=side;
let _e737=d_9;
let _e740=d_9;
outline=max(((abs((_e730-1.8f))-0.63f)+(0.235f*_e737)),(abs(_e740)-1.35f));
let _e746=outline;
let _e748=w_1;
let _e750=aa_5;
let _e753=band_2(_e746,0.085f,(_e748+(0.24f*_e750)));
triangle=_e753;
let _e755=dist;
let _e759=aa_5;
let _e760=band_2((_e755-3f),0.16f,_e759);
let _e761=side;
let _e764=w_1;
let _e765=repeatPaint(_e761,0.82f,0.65f,_e764);
giveWay=(_e760*_e765);
let _e770=w_1;
let _e772=side;
let _e776=w_1;
let _e779=side;
lane=(smoothstep(0.16f,(0.16f+_e770),_e772)*(1f-smoothstep((3.4f-_e776),3.4f,_e779)));
let _e784=triangle;
let _e785=giveWay;
let _e787=lane;
warning=(max(_e784,_e785)*_e787);
let _e789=centre_1;
let _e791=aa_5;
let _e794=aa_5;
let _e796=dist;
centre_1=(_e789*smoothstep((2.4f-_e791),(2.4f+_e794),_e796));
let _e799=shoulder;
let _e801=aa_5;
let _e804=aa_5;
let _e806=dist;
shoulder=(_e799*smoothstep((0.8f-_e801),(0.8f+_e804),_e806));
}
}
let _e809=c_7;
let _e810=ivory;
let _e811=shoulder;
let _e812=warning;
let _e814=paint;
c_7=mix(_e809,_e810,vec3((max(_e811,_e812)*_e814)));
let _e818=c_7;
let _e819=yellow;
if _e819{
local_17=vec3f(1f,0.739f,0.139f);
}
else{
let _e824=ivory;
local_17=_e824;
}
let _e826=local_17;
let _e827=centre_1;
let _e828=paint;
c_7=mix(_e818,_e826,vec3((_e827*_e828)));
let _e832=x_4;
let _e836=w_1;
let _e837=band_2((_e832-3.31f),0.058f,_e836);
let _e838=uv_1;
let _e848=along;
let _e849=band_2(((_e838.y-(floor((_e838.y/12f))*12f))-6f),0.089f,_e848);
stud=(_e837*_e849);
let _e852=c_7;
let _e857=stud;
let _e860=dist;
let _e865=global.twilight;
c_7=mix(_e852,vec3f(1.08f,0.984f,0.77f),vec3(((_e857*smoothstep(3f,6f,_e860))*(0.64f+(0.36f*_e865)))));
let _e873=x_4;
let _e875=aggregate;
gravel=smoothstep(3.91f,4.04f,(_e873+(0.23f*(_e875.x-0.5f))));
let _e883=c_7;
let _e890=stone_1;
let _e895=gravel;
c_7=mix(_e883,(vec3f(0.553f,0.509f,0.437f)*(0.64f+(0.71f*_e890.y))),vec3(_e895));
let _e898=c_7;
let _e899=tint_1;
return(_e898*_e899.x);
}
fn roadMoisture(normal_3:vec3f,exposure_1:f32,worn_1:f32)->vec3f{
var normal_4:vec3f;
var exposure_2:f32;
var worn_2:f32;
var x_5:f32;
var water_1:f32;
var paved:bool;
var local_18:f32;
var local_19:f32;
var local_20:f32;
var drainage:f32;
var local_21:f32;
var edge_2:f32;
var shade:f32;
var wetness:f32;
var film_1:f32;
var pool:f32=0f;
var basin:vec2f;
var depth_3:f32;
var levelRoad:f32;
var low_3:f32;
var gutter:f32;
var wet_2:f32;
normal_4=normal_3;
exposure_2=exposure_1;
worn_2=worn_1;
let _e175=uv_1;
x_5=abs(_e175.x);
let _e179=global.roadFilm;
water_1=_e179.x;
let _e182=kind_1;
let _e185=kind_1;
paved=((_e182==5i)||(_e185==32i));
let _e190=kind_1;
if(_e190==20i){
local_20=0.39f;
}
else{
let _e194=kind_1;
if(_e194==16i){
local_19=0.68f;
}
else{
let _e198=kind_1;
if(_e198==29i){
local_18=0.82f;
}
else{
local_18=1f;
}
let _e204=local_18;
local_19=_e204;
}
let _e206=local_19;
local_20=_e206;
}
let _e208=local_20;
drainage=_e208;
let _e210=paved;
if _e210{
let _e213=x_5;
local_21=smoothstep(2.97f,3.72f,_e213);
}
else{
local_21=0f;
}
let _e217=local_21;
edge_2=_e217;
let _e220=exposure_2;
shade=(1f-clamp(_e220,0f,1f));
let _e226=point_1;
let _e230=noise2_((_e226.xz*0.018f));
let _e232=water_1;
wetness=(_e230+(0.15f*_e232));
let _e236=wetness;
let _e238=shade;
let _e241=edge_2;
let _e245=worn_2;
let _e250=water_1;
wetness=(_e236+((((0.14f*_e238)+(0.12f*_e241))-(0.17f*_e245))*(1f-(0.77f*_e250))));
let _e257=wetness;
film_1=smoothstep(0.29f,0.69f,_e257);
let _e262=paved;
if _e262{
{
let _e263=uv_1;
let _e268=point_1;
basin=((_e263*vec2f(0.132f,0.032f))+(_e268.zx*0.0051f));
let _e274=basin;
let _e275=noise2_(_e274);
let _e277=basin;
let _e280=noise2_((_e277*3.8f));
let _e284=water_1;
depth_3=((_e275+(0.16f*_e280))+(0.1f*_e284));
let _e291=normal_4;
levelRoad=(1f-smoothstep(0.018f,0.062f,length(_e291.xz)));
let _e298=worn_2;
let _e300=x_5;
let _e305=band_2((_e300-3.31f),0.23f,0.18f);
low_3=max((0.79f*_e298),_e305);
let _e308=levelRoad;
let _e309=low_3;
let _e313=water_1;
let _e317=global.roadFilm;
let _e323=depth_3;
pool=((((_e308*_e309)*smoothstep(0.25f,0.72f,_e313))*(1f-_e317.y))*smoothstep(0.588f,0.71f,_e323));
let _e326=x_5;
let _e331=band_2((_e326-3.64f),0.084f,0.16f);
let _e333=levelRoad;
let _e336=global.weather;
gutter=((_e331*(1f-_e333))*_e336.x);
let _e340=film_1;
let _e341=pool;
let _e342=gutter;
film_1=max(_e340,max(_e341,_e342));
}
}
let _e345=water_1;
let _e346=global.roadFilm;
let _e350=global.shelter;
let _e355=film_1;
let _e359=pool;
wet_2=((max(_e345,_e346.y)*(1f-_e350))*((0.35f+(0.45f*_e355))+(0.2f*_e359)));
let _e364=film_1;
let _e365=drainage;
let _e367=pool;
let _e368=wet_2;
let _e369=drainage;
return vec3f((_e364*_e365),_e367,(_e368*_e369));
}
fn cavity()->f32{
var p_8:vec3f;
var between:f32;
var perch:f32;
var crank:f32;
var neck:f32;
var seams:f32;
var legs:f32;
let _e169=localPos_1;
p_8=_e169;
let _e174=p_8;
between=(1f-smoothstep(0.016f,0.135f,abs(_e174.x)));
let _e180=p_8;
let _e187=p_8;
perch=dot((_e180.yz-vec2f(0.94f,-0.206f)),(_e187.yz-vec2f(0.94f,-0.206f)));
let _e196=p_8;
let _e202=p_8;
crank=dot((_e196.yz-vec2f(0.277f,0f)),(_e202.yz-vec2f(0.277f,0f)));
let _e210=p_8;
let _e216=p_8;
neck=dot((_e210.yz-vec2f(1.4f,0.297f)),(_e216.yz-vec2f(1.4f,0.297f)));
let _e228=perch;
let _e236=crank;
let _e245=neck;
seams=(((0.29f*(1f-smoothstep(0.002f,0.029f,_e228)))+(0.19f*(1f-smoothstep(0.001f,0.034f,_e236))))+(0.26f*(1f-smoothstep(0.001f,0.018f,_e245))));
let _e254=p_8;
legs=(1f-smoothstep(0.35f,1.2f,_e254.y));
let _e260=between;
let _e262=legs;
let _e264=seams;
let _e272=p_8;
return((1f-(_e260*((0.13f*_e262)+_e264)))*(0.54f+(0.46f*smoothstep(0.008f,0.116f,_e272.y))));
}
fn microfacet(nh_1:f32,nv_1:f32,facing_3:f32,rough_2:f32)->f32{
var nh_2:f32;
var nv_2:f32;
var facing_4:f32;
var rough_3:f32;
var a2_2:f32;
var distribution:f32;
var smith:f32;
nh_2=nh_1;
nv_2=nv_1;
facing_4=facing_3;
rough_3=rough_2;
let _e178=rough_3;
let _e179=sq(_e178);
let _e180=sq(_e179);
a2_2=max(0.002f,_e180);
let _e183=a2_2;
let _e187=a2_2;
let _e189=nh_2;
let _e190=sq(_e189);
let _e193=sq((1f-((1f-_e187)*_e190)));
distribution=(_e183/(3.141593f*_e193));
let _e198=nv_2;
let _e199=a2_2;
let _e201=a2_2;
let _e203=facing_4;
let _e204=sq(_e203);
let _e209=facing_4;
let _e210=a2_2;
let _e212=a2_2;
let _e214=nv_2;
let _e215=sq(_e214);
smith=(0.5f/((_e198*sqrt((_e199+((1f-_e201)*_e204))))+(_e209*sqrt((_e210+((1f-_e212)*_e215))))));
let _e223=distribution;
let _e224=smith;
let _e226=facing_4;
return((_e223*_e224)*_e226);
}
fn rockLight(base:vec3f,n_1:vec3f,v_13:vec3f,facing_5:f32,lit_3:f32,material_1:vec2f,haze_7:vec3f)->vec3f{
var base_1:vec3f;
var n_2:vec3f;
var v_14:vec3f;
var facing_6:f32;
var lit_4:f32;
var material_2:vec2f;
var haze_8:vec3f;
var h_4:vec3f;
var nh_3:f32;
var nv_3:f32;
var rough_4:f32;
var fresnel:f32;
var direct_1:f32;
var reflectance:f32;
var skyLight:vec3f;
base_1=base;
n_2=n_1;
v_14=v_13;
facing_6=facing_5;
lit_4=lit_3;
material_2=material_1;
haze_8=haze_7;
let _e183=global.light;
let _e184=v_14;
h_4=(_e183-_e184);
let _e187=h_4;
let _e189=h_4;
let _e190=h_4;
h_4=(_e187*inverseSqrt(max(0.000001f,dot(_e189,_e190))));
let _e195=n_2;
let _e196=h_4;
nh_3=clamp(dot(_e195,_e196),0f,1f);
let _e202=n_2;
let _e203=v_14;
nv_3=clamp(abs(dot(_e202,_e203)),0.04f,1f);
let _e211=material_2;
let _e214=n_2;
let _e215=fwidth(_e214);
rough_4=min(0.98f,(_e211.x+(0.16f*length(_e215))));
let _e221=material_2;
let _e225=global.light;
let _e226=h_4;
fresnel=mix(_e221.y,1f,pow((1f-clamp(dot(_e225,_e226),0f,1f)),5f));
let _e236=fresnel;
let _e237=nh_3;
let _e238=nv_3;
let _e239=facing_6;
let _e240=rough_4;
let _e241=microfacet(_e237,_e238,_e239,_e240);
direct_1=(_e236*_e241);
let _e244=material_2;
let _e246=material_2;
let _e249=rough_4;
let _e253=nv_3;
reflectance=mix(_e244.y,max(_e246.y,(1f-_e249)),pow((1f-_e253),5f));
let _e259=global.fill;
let _e260=haze_8;
let _e262=v_14;
let _e263=n_2;
skyLight=mix(_e259,_e260,vec3(max(0f,reflect(_e262,_e263).y)));
let _e270=base_1;
let _e272=reflectance;
let _e275=skyLight;
let _e276=reflectance;
let _e279=global.beam;
let _e280=lit_4;
let _e283=direct_1;
return(((_e270*(1f-_e272))+(_e275*_e276))+((_e279*_e280)*min(0.88f,_e283)));
}
fn lacquer(base_2:vec3f,n_3:vec3f,v_15:vec3f,facing_7:f32,lit_5:f32,haze_9:vec3f)->vec3f{
var base_3:vec3f;
var n_4:vec3f;
var v_16:vec3f;
var facing_8:f32;
var lit_6:f32;
var haze_10:vec3f;
var lens:bool;
var metal:bool;
var carbon:bool;
var frame:bool;
var flake:bool;
var laminate:bool;
var local_22:f32;
var local_23:f32;
var local_24:f32;
var local_25:f32;
var local_26:f32;
var rough_5:f32;
var roughAA:f32;
var nv_4:f32;
var local_27:f32;
var coat:f32;
var local_28:f32;
var local_29:f32;
var local_30:f32;
var local_31:f32;
var local_32:f32;
var f0_:f32;
var edge_3:f32;
var fresnel_1:f32;
var h_5:vec3f;
var nh_4:f32;
var glint_1:f32;
var polish:f32;
var reflected:vec3f;
var bounce:vec3f;
var q_9:vec2f;
var twill:vec2f;
var resolve:f32;
var warp:f32;
var fibres:f32;
var tex:vec2f;
var detail:f32;
base_3=base_2;
n_4=n_3;
v_16=v_15;
facing_8=facing_7;
lit_6=lit_5;
haze_10=haze_9;
let _e181=kind_1;
lens=(_e181==42i);
let _e185=kind_1;
let _e188=kind_1;
metal=((_e185==43i)||(_e188==36i));
let _e193=kind_1;
carbon=(_e193==44i);
let _e197=kind_1;
let _e200=uv_1;
frame=((_e197==46i)&&(_e200.y<0.5f));
let _e206=frame;
let _e207=actors[actorSlot()].finish;
flake=(_e206&&(_e207.y==1f));
let _e213=frame;
let _e214=actors[actorSlot()].finish;
laminate=(_e213&&(_e214.y==2f));
let _e220=lens;
if _e220{
local_26=0.088f;
}
else{
let _e222=metal;
if _e222{
local_25=0.27f;
}
else{
let _e224=carbon;
if _e224{
local_24=0.33f;
}
else{
let _e226=kind_1;
if(_e226==46i){
let _e229=flake;
if _e229{
local_22=0.195f;
}
else{
local_22=0.14f;
}
let _e233=local_22;
let _e235=actors[actorSlot()].finish;
local_23=(_e233+(0.255f*_e235.x));
}
else{
local_23=0.22f;
}
let _e241=local_23;
local_24=_e241;
}
let _e243=local_24;
local_25=_e243;
}
let _e245=local_25;
local_26=_e245;
}
let _e247=local_26;
rough_5=_e247;
let _e249=n_4;
let _e250=fwidth(_e249);
roughAA=clamp((length(_e250)*0.12f),0f,0.24f);
let _e259=rough_5;
let _e260=roughAA;
rough_5=min(0.95f,(_e259+_e260));
let _e263=n_4;
let _e264=v_16;
nv_4=clamp(abs(dot(_e263,_e264)),0.04f,1f);
let _e271=kind_1;
if(_e271==46i){
let _e275=actors[actorSlot()].finish;
local_27=(1f-(_e275.x*0.33f));
}
else{
local_27=1f;
}
let _e282=local_27;
coat=_e282;
let _e284=lens;
if _e284{
local_32=0.4f;
}
else{
let _e286=metal;
if _e286{
local_31=0.62f;
}
else{
let _e288=carbon;
if _e288{
local_30=0.052f;
}
else{
let _e290=flake;
if _e290{
local_29=0.36f;
}
else{
let _e292=laminate;
if _e292{
local_28=0.065f;
}
else{
local_28=0.04f;
}
let _e296=local_28;
local_29=_e296;
}
let _e298=local_29;
local_30=_e298;
}
let _e300=local_30;
local_31=_e300;
}
let _e302=local_31;
local_32=_e302;
}
let _e304=local_32;
f0_=_e304;
let _e307=nv_4;
edge_3=pow((1f-_e307),5f);
let _e312=f0_;
let _e314=edge_3;
fresnel_1=mix(_e312,1f,_e314);
let _e317=global.light;
let _e318=v_16;
h_5=(_e317-_e318);
let _e321=h_5;
let _e323=h_5;
let _e324=h_5;
h_5=(_e321*inverseSqrt(max(0.000001f,dot(_e323,_e324))));
let _e329=n_4;
let _e330=h_5;
nh_4=clamp(dot(_e329,_e330),0f,1f);
let _e337=nh_4;
let _e338=nv_4;
let _e339=facing_8;
let _e340=rough_5;
let _e341=microfacet(_e337,_e338,_e339,_e340);
let _e342=fresnel_1;
glint_1=min(1.3f,(_e341*_e342));
let _e347=rough_5;
let _e351=coat;
polish=((1f-(_e347*0.81f))*_e351);
let _e354=v_16;
let _e355=n_4;
let _e357=rough_5;
let _e358=haze_10;
let _e359=environment(reflect(_e354,_e355),_e357,_e358);
reflected=_e359;
let _e361=reflected;
let _e362=fresnel_1;
let _e365=polish;
bounce=((_e361*sqrt(_e362))*_e365);
let _e368=lens;
if _e368{
let _e369=bounce;
let _e370=tint_1;
let _e378=edge_3;
bounce=(_e369*mix((_e370+vec3(0.41f)),vec3f(0.32f,1.16f,1.4f),vec3(_e378)));
}
let _e382=flake;
if _e382{
{
let _e383=bounce;
let _e386=tint_1;
let _e392=edge_3;
bounce=(_e383*mix((vec3(0.24f)+(1.04f*_e386)),vec3(1f),vec3(_e392)));
let _e396=base_3;
let _e400=nv_4;
base_3=(_e396*(1f+(0.13f*(1f-_e400))));
}
}
else{
let _e405=laminate;
if _e405{
{
let _e406=localPos_1;
let _e408=localPos_1;
q_9=(_e406.yz+(_e408.x*vec2f(0.77f,-0.64f)));
let _e417=q_9;
let _e419=q_9;
let _e422=q_9;
let _e424=q_9;
twill=(vec2f((_e417.x+_e419.y),(_e422.x-_e424.y))*94f);
let _e434=twill;
let _e435=fwidth(_e434);
resolve=(1f-smoothstep(0.14f,0.69f,length(_e435)));
let _e440=twill;
let _e445=twill;
warp=(sin((_e440.x*6.283f))+sin((_e445.y*6.283f)));
let _e457=warp;
fibres=mix(0.73f,1.27f,smoothstep(-0.28f,0.28f,_e457));
let _e465=base_3;
let _e470=fibres;
let _e471=resolve;
base_3=((vec3f(0.042f,0.051f,0.069f)+(_e465*0.13f))*mix(1f,_e470,_e471));
let _e474=bounce;
let _e477=resolve;
let _e479=warp;
bounce=(_e474*(0.79f+((0.21f*_e477)*_e479)));
}
}
else{
let _e483=carbon;
if _e483{
{
let _e484=localPos_1;
let _e490=localPos_1;
tex=((_e484.xy+(vec2f(0.53f,-0.71f)*_e490.z))*590f);
let _e500=tex;
let _e501=fwidth(_e500);
detail=(1f-smoothstep(0.26f,2.74f,length(_e501)));
let _e506=base_3;
let _e509=detail;
let _e511=tex;
let _e513=tex;
let _e518=tex;
let _e520=tex;
base_3=(_e506*(1f+(((0.19f*_e509)*sin((_e511.x+_e513.y)))*sin((_e518.x-_e520.y)))));
}
}
}
}
let _e527=base_3;
let _e529=fresnel_1;
let _e530=polish;
let _e534=bounce;
let _e536=global.glow;
let _e537=lit_6;
let _e539=glint_1;
let _e541=polish;
return(((_e527*(1f-(_e529*_e530)))+_e534)+(((_e536*_e537)*_e539)*_e541));
}
fn main_1(){
var v_17:vec3f;
var d_10:f32;
var sun_6:f32;
var haze_11:vec3f;
var marine:f32;
var air:vec3f;
var q_10:vec3f;
var along_1:f32;
var crossRoad:f32;
var reach_2:f32;
var radius_3:f32;
var height:f32;
var radius_4:f32;
var axle:f32;
var tyre:f32;
var ambient:f32;
var streak_1:f32;
var spread:f32;
var density_2:f32;
var alpha:f32;
var alpha_1:f32;
var cloud:f32;
var blanket:f32;
var sunlight:f32;
var c_8:vec3f;
var leaf:vec4f;
var scatter_1:f32;
var frost:f32;
var across_2:f32;
var key_1:f32;
var frostLine:f32;
var wall_3:vec2f;
var macro_:f32;
var grainy:f32;
var fault:f32;
var grains:f32;
var ledge:f32;
var bounce_1:f32;
var flow:vec2f;
var n_5:f32;
var magma:f32;
var veins:f32;
var breakup:f32;
var heat:f32;
var ink_1:f32;
var selected:bool;
var local_33:vec3f;
var panel:vec3f;
var local_34:vec3f;
var text:vec3f;
var foam:f32;
var n_6:vec3f;
var dotL:f32;
var facing_9:f32;
var local_35:f32;
var lit_7:f32;
var fresnel_2:f32;
var spec:f32;
var worn_3:f32=0f;
var material_3:vec2f=vec2f(0.94f,0.03f);
var drift_3:f32;
var level:f32;
var cover:f32;
var block:vec2f;
var blur_2:f32;
var edge_4:vec2f;
var joint:f32;
var stone_2:f32;
var paving:vec3f;
var border:f32;
var grit_3:vec4f;
var track:f32;
var y_2:f32;
var wood:vec2f;
var grainWidth:f32;
var joint_1:f32;
var strip_1:f32;
var tiles:vec2f;
var lines:f32;
var tile:vec2f;
var block_1:vec2f;
var blur_3:f32;
var chip:f32;
var joint_2:vec2f;
var seam_1:f32;
var rock:vec2f;
var grainRock:vec4f;
var grit_4:vec4f;
var cleft:f32;
var bare:vec3f;
var sandstone:f32;
var h_6:f32;
var bed_1:f32;
var thin:f32;
var tone:vec3f;
var wall_4:f32;
var varnish:f32;
var adhesion:f32;
var cap:f32;
var damp_1:f32;
var link:f32;
var style_1:f32;
var diagonal:f32;
var chevron:f32;
var ink_2:vec3f;
var tip:f32;
var indirect:vec3f;
var diffuse:f32;
var gloss:f32;
var roadway:bool;
var moisture:vec3f;
var filmWater:f32;
var pool_1:f32;
var wet_3:f32;
var r_4:vec3f;
var reflection_2:vec3f;
var ripple:vec2f;
var q_11:vec2f;
var reflected_1:vec3f;
var clouds_2:f32;
var frostUV:vec2f;
var frost_1:f32;
var crust_1:f32;
var alpha_2:f32;
var nh_5:f32;
var nv_5:f32;
var ggx:f32;
var smith_1:f32;
var layer_1:f32;
var drift_4:f32;
var local_36:f32;
var bank_1:f32;
var delta:vec2f;
var along_2:f32;
var across_3:f32;
var axle_1:f32;
var contact:f32;
var ambient_1:f32;
var lamp:vec2f;
var ray_3:vec2f;
var t_4:f32;
var shift:vec2f;
var axis_1:vec2f;
var behind:f32;
var spread_1:f32;
var width_1:f32;
var streak_2:f32;
var strength:f32;
var night_1:f32;
var cone:f32;
var flame:f32;
var radius_5:f32;
var edge_5:f32;
var handle:f32;
var cup:f32;
var base_4:f32;
var steam_1:f32;
var ink_3:f32;
var white:f32;
var tile_1:vec2f;
var cell_1:vec2f;
var f_1:vec2f;
var seed:vec4f;
var aa_6:vec2f;
var mullion:f32;
var spandrel:f32;
var pane:f32;
var along_3:vec3f;
var gn:vec3f;
var r_5:vec3f;
var fr:f32;
var reflection_3:vec3f;
var blind:f32;
var room:vec3f;
var enabled:f32;
var glass:vec3f;
var frame_1:vec3f;
var r_6:vec3f;
var glass_1:vec3f;
var grid:vec2f;
var width_2:f32;
var hole:f32;
var blend:f32;
var pitch:f32;
var ridge_1:f32;
var seam_2:f32;
var contrast:f32;
var tread:f32;
var motion:f32;
var moving:f32;
var local_37:f32;
var local_38:f32;
var wisp_1:f32;
var detail_1:f32;
var edge_6:f32;
var local_39:f32;
var fibre:f32;
var weave:f32;
var crease_1:f32;
var tension:f32;
var fold:f32;
var filtered:f32;
var offset:vec2f;
var r_7:f32;
var phase_1:f32;
var bend:f32;
var angle:f32;
var across_4:f32;
var rock_1:f32;
var channel:f32;
var width_3:f32;
var hot:f32;
var split:f32;
var margin:f32;
var rim_2:f32;
var vein:f32;
var core:f32;
var heat_1:f32;
var spread_2:f32;
var delta_1:vec2f;
var side_1:f32;
var facing_10:f32;
var warm:f32;
var veil_1:f32;
var lit_8:f32;
var air_1:f32;
var valleyMist:f32;
var fog:f32;
var into:f32;
var veil_2:f32;
var h_7:f32;
var q_12:vec2f;
var top:f32;
var density_3:f32;
var cap_1:vec3f;
let _e169=point_1;
let _e170=global.eye;
v_17=(_e169-_e170);
let _e173=v_17;
d_10=length(_e173);
let _e176=v_17;
let _e178=d_10;
v_17=(_e176/vec3(max(0.0001f,_e178)));
let _e183=v_17;
let _e184=global.light;
sun_6=max(0f,dot(_e183,_e184));
let _e188=global.horizon;
let _e189=global.glow;
let _e190=sun_6;
haze_11=mix(_e188,_e189,vec3((pow(_e190,5f)*0.64f)));
let _e198=haze_11;
let _e204=global.fill;
let _e208=global.weather;
haze_11=mix(_e198,(vec3f(0.57f,0.63f,0.68f)*(vec3(0.43f)+_e204)),vec3((_e208.y*0.73f)));
let _e214=global.seaAir;
let _e217=d_10;
marine=(_e214*smoothstep(175f,950f,_e217));
let _e221=kind_1;
let _e224=marine;
if((_e221==1i)||(_e224>=1f)){
{
let _e228=v_17;
let _e229=sun_6;
let _e230=haze_11;
let _e231=skyColour(_e228,_e229,_e230);
air=_e231;
let _e233=air;
let _e234=v_17;
let _e236=sun_6;
let _e237=shafts(_e234,29f,_e236);
air=(_e233+_e237);
let _e239=air;
let _e240=v_17;
let _e242=plume(_e239,_e240,30000f);
let _e243=film(_e242);
pixel=vec4f(_e243.x,_e243.y,_e243.z,1f);
return;
}
}
let _e249=global.bore;
let _e253=kind_1;
let _e256=kind_1;
let _e260=kind_1;
let _e265=point_1;
let _e267=global.bore;
if(((_e249.w>0f)&&(((_e253==3i)||(_e256==4i))||(_e260==69i)))&&(abs((_e265.y-_e267.y))<60f)){
{
let _e274=point_1;
let _e275=global.bore;
q_10=(_e274-_e275.xyz);
let _e279=q_10;
let _e281=global.boreAxis;
along_1=dot(_e279.xz,_e281.xz);
let _e285=q_10;
let _e287=global.boreAxis;
let _e290=global.boreAxis;
crossRoad=abs(dot(_e285.xz,vec2f(-(_e287.z),_e290.x)));
let _e296=global.bore;
let _e298=along_1;
reach_2=(_e296.w-abs(_e298));
let _e306=reach_2;
radius_3=mix(6f,22f,smoothstep(45f,115f,_e306));
let _e310=q_10;
let _e312=along_1;
let _e313=global.boreAxis;
height=(_e310.y-(_e312*_e313.y));
let _e318=kind_1;
let _e321=d_10;
let _e325=crossRoad;
let _e329=reach_2;
if((((_e318==69i)&&(_e321<96f))&&(_e325<32f))&&(_e329> -30f)){
discard;
}
let _e334=reach_2;
let _e337=height;
let _e342=crossRoad;
let _e343=sq(_e342);
let _e345=height;
let _e349=sq(max(0f,(_e345-2.4f)));
let _e351=radius_3;
let _e352=sq(_e351);
if(((_e334>0f)&&(_e337> -2f))&&((_e343+_e349)<_e352)){
discard;
}
}
}
let _e355=kind_1;
if(_e355==70i){
{
let _e358=uv_1;
let _e359=uv_1;
radius_4=dot(_e358,_e359);
let _e362=radius_4;
if(_e362>1f){
discard;
}
let _e365=tint_1;
let _e368=radius_4;
let _e372=film((_e365*(1.45f-(0.72f*_e368))));
pixel=vec4f(_e372.x,_e372.y,_e372.z,1f);
return;
}
}
let _e378=kind_1;
if(_e378==60i){
{
let _e381=uv_1;
let _e386=uv_1;
axle=min(abs((_e381.y+0.428f)),abs((_e386.y-0.582f)));
let _e396=uv_1;
let _e400=sq((_e396.x*9f));
let _e401=axle;
let _e404=sq((_e401*5.3f));
tyre=(1f-smoothstep(0f,1f,(_e400+_e404)));
let _e412=uv_1;
let _e416=sq((_e412.x*1.85f));
let _e417=uv_1;
let _e421=sq((_e417.y*0.83f));
ambient=(1f-smoothstep(0f,1f,(_e416+_e421)));
let _e429=tint_1;
let _e432=ambient;
let _e435=tyre;
pixel=vec4f(0.026f,0.043f,0.082f,(_e429.x*((0.19f*_e432)+(0.49f*_e435))));
return;
}
}
let _e440=kind_1;
if(_e440==61i){
{
let _e446=uv_1;
let _e449=uv_1;
streak_1=(1f-smoothstep(0f,1f,(abs(_e446.x)+abs(_e449.y))));
let _e458=point_1;
let _e462=noise2_((_e458.xz*0.19f));
spread=smoothstep(0.14f,0.86f,_e462);
let _e468=tint_1;
let _e470=streak_1;
let _e472=spread;
let _e476=global.twilight;
pixel=vec4f(0.95f,0.12f,0.031f,(((_e468.x*_e470)*_e472)*(0.24f+(0.44f*_e476))));
return;
}
}
let _e481=kind_1;
if(_e481==52i){
{
let _e487=uv_1;
let _e488=uv_1;
density_2=(1f-smoothstep(0f,1f,dot(_e487,_e488)));
let _e494=global.fill;
let _e497=global.glow;
let _e500=film(((0.72f*_e494)+(0.36f*_e497)));
let _e502=tint_1;
let _e505=density_2;
let _e507=actorFade();
pixel=vec4f(_e500.x,_e500.y,_e500.z,(((0.19f*_e502.x)*_e505)*_e507));
return;
}
}
let _e513=kind_1;
if(_e513==31i){
{
let _e516=tint_1;
let _e518=global.roadFilm;
let _e524=uv_1;
let _e525=uv_1;
alpha=((_e516.x*_e518.x)*(1f-smoothstep(0.04f,1f,dot(_e524,_e525))));
let _e532=global.fill;
let _e535=global.glow;
let _e538=film(((0.68f*_e532)+(0.4f*_e535)));
let _e539=alpha;
let _e542=actorFade();
pixel=vec4f(_e538.x,_e538.y,_e538.z,((_e539*0.48f)*_e542));
return;
}
}
let _e548=kind_1;
if(_e548==7i){
{
let _e554=uv_1;
let _e555=uv_1;
alpha_1=(1f-smoothstep(0.04f,1f,dot(_e554,_e555)));
let _e560=tint_1;
if(_e560.y>0.5f){
{
let _e564=global.weather;
let _e566=global.front;
let _e569=global.weather;
cloud=max(_e564.x,max((_e566*0.72f),(_e569.y*0.61f)));
let _e576=alpha_1;
let _e579=d_10;
let _e581=visibility(_e579,0.5f);
let _e588=cloud;
alpha_1=(_e576*((0.23f+(0.77f*_e581))*(1f-(0.87f*smoothstep(0.06f,0.97f,_e588)))));
}
}
let _e597=alpha_1;
let _e598=tint_1;
let _e603=global.twilight;
let _e607=actorFade();
pixel=vec4f(0.026f,0.043f,0.082f,(((_e597*_e598.x)*(1f-(0.32f*_e603)))*_e607));
return;
}
}
let _e610=point_1;
let _e611=global.light;
let _e612=cloudUV(_e610,_e611);
let _e613=cloudCover(_e612);
blanket=_e613;
let _e618=global.front;
let _e623=blanket;
sunlight=(1f-((0.36f+(0.14f*_e618))*smoothstep(0.45f,0.66f,_e623)));
let _e628=sunlight;
let _e631=global.shelter;
let _e636=d_10;
sunlight=(_e628*(1f-((0.8f*_e631)*(1f-smoothstep(4f,54f,_e636)))));
let _e642=tint_1;
c_8=_e642;
let _e644=kind_1;
if(_e644==2i){
{
let _e647=v_17;
let _e648=d_10;
let _e649=haze_11;
let _e650=lake(_e647,_e648,_e649);
c_8=_e650;
}
}
else{
let _e651=kind_1;
if(_e651==6i){
{
let _e654=uv_1;
let _e657=textureSampleBias(forest_t,forest_s,_e654,-0.53f);
leaf=_e657;
let _e659=leaf;
if(_e659.w<0.44f){
discard;
}
let _e665=sun_6;
let _e669=N_1;
scatter_1=((0.61f+(0.43f*_e665))+(0.23f*_e669.y));
let _e676=N_1;
let _e683=global.roadFilm;
frost=(smoothstep(0.3f,0.92f,_e676.y)*(1f-smoothstep(-1f,3f,_e683.z)));
let _e689=leaf;
let _e691=tint_1;
let _e693=global.fill;
let _e696=global.beam;
let _e697=scatter_1;
let _e699=sunlight;
let _e704=leaf;
c_8=(((_e689.xyz*_e691)*((_e693*0.82f)+((_e696*_e697)*_e699)))/vec3(max(0.51f,_e704.w)));
let _e709=uv_1;
across_2=((fract((_e709.x*4f))-0.5f)*2f);
let _e719=global.light;
let _e721=v_17;
let _e724=v_17;
let _e731=global.twilight;
key_1=(dot(_e719.xz,normalize(vec2f(-(_e721.z),_e724.x)))*(1f-(0.6f*_e731)));
let _e736=c_8;
let _e739=across_2;
let _e741=key_1;
let _e743=sunlight;
let _e747=key_1;
c_8=(_e736*((1f+(((0.36f*_e739)*_e741)*_e743))-(0.08f*abs(_e747))));
let _e752=c_8;
let _e753=global.glow;
let _e754=sunlight;
let _e758=global.weather;
let _e763=sun_6;
let _e769=leaf;
c_8=(_e752+((((_e753*_e754)*(0.071f+(0.13f*_e758.z)))*pow(_e763,5f))*smoothstep(0.23f,0.85f,_e769.w)));
let _e774=c_8;
let _e780=global.fill;
let _e784=global.weather;
let _e786=frost;
c_8=mix(_e774,(vec3f(0.79f,0.86f,0.92f)*(vec3(0.3f)+_e780)),vec3(((_e784.z*_e786)*0.8f)));
let _e792=global.season;
if(_e792==1f){
let _e795=c_8;
let _e796=c_8;
let _e800=c_8;
let _e804=c_8;
let _e811=point_1;
c_8=mix(_e795,vec3f((_e796.y*1.99f),(_e800.y*0.84f),(_e804.z*0.64f)),vec3((0.55f+(0.33f*sin((_e811.x*0.8f))))));
}
let _e820=global.season;
if(_e820==2f){
{
let _e825=point_1;
let _e827=global.snowRise;
frostLine=smoothstep(235f,485f,(_e825.y-_e827));
let _e831=c_8;
let _e837=global.fill;
let _e841=frostLine;
let _e844=c_8;
c_8=mix(_e831,(vec3f(0.785f,0.857f,0.93f)*(vec3(0.27f)+_e837)),vec3(((_e841*smoothstep(0.23f,0.6f,_e844.y))*0.92f)));
}
}
let _e852=global.season;
if(_e852==3f){
let _e855=c_8;
c_8=(_e855*vec3f(1.17f,1.13f,0.88f));
}
}
}
else{
let _e861=kind_1;
if(_e861==67i){
{
let _e864=uv_1;
wall_3=(_e864*vec2f(0.048f,0.087f));
let _e870=wall_3;
let _e873=noise2_((_e870*0.16f));
macro_=_e873;
let _e875=wall_3;
let _e877=macro_;
let _e881=noise2_((_e875+vec2((0.061f*_e877))));
grainy=_e881;
let _e885=grainy;
fault=smoothstep(0.012f,0.087f,abs((_e885-0.485f)));
let _e891=wall_3;
let _e894=noise2_((_e891*3.14f));
grains=_e894;
let _e897=uv_1;
let _e901=uv_1;
let _e906=macro_;
ledge=sin((((1.5f*_e897.y)+(0.38f*_e901.x))+(12f*_e906)));
let _e911=tint_1;
let _e919=grainy;
let _e923=macro_;
let _e927=grains;
let _e931=ledge;
let _e937=fault;
c_8=(((_e911*vec3f(0.65f,0.8f,1.03f))*((((0.14f+(0.31f*_e919))+(0.18f*_e923))+(0.47f*_e927))+(0.084f*_e931)))*(0.62f+(0.38f*_e937)));
let _e944=uv_1;
bounce_1=(1f-smoothstep(0.4f,10f,_e944.y));
let _e949=c_8;
let _e954=bounce_1;
let _e958=grainy;
c_8=(_e949+((vec3f(0.26f,0.065f,0.011f)*_e954)*(0.25f+(0.92f*_e958))));
}
}
else{
let _e963=kind_1;
if(_e963==68i){
{
let _e966=uv_1;
flow=(_e966*vec2f(0.036f,0.083f));
let _e972=flow;
let _e975=global.time;
let _e982=noise2_(((_e972*0.33f)+vec2f((-(_e975)*0.008f),0f)));
n_5=_e982;
let _e984=flow;
let _e986=n_5;
let _e988=global.time;
let _e992=n_5;
let _e997=noise2_((_e984+vec2f(((0.18f*_e986)-(_e988*0.025f)),(_e992*0.12f))));
magma=_e997;
let _e1002=magma;
veins=(1f-smoothstep(0.012f,0.125f,abs((_e1002-0.48f))));
let _e1010=flow;
let _e1012=global.time;
let _e1016=magma;
let _e1021=noise2_(((2.8f*_e1010)+vec2f((-(_e1012)*0.082f),(_e1016*0.27f))));
breakup=_e1021;
let _e1025=n_5;
let _e1028=magma;
let _e1033=breakup;
heat=smoothstep(0.27f,0.68f,(((_e1025*0.41f)+(_e1028*0.42f))+(0.17f*_e1033)));
let _e1042=tint_1;
let _e1045=heat;
let _e1052=veins;
c_8=(mix(vec3f(0.105f,0.035f,0.032f),(_e1042*1.27f),vec3(_e1045))+(vec3f(0.9f,0.55f,0.11f)*_e1052));
}
}
else{
let _e1055=kind_1;
if(_e1055==66i){
{
let _e1058=uv_1;
let _e1061=textureSampleBias(forest_t,forest_s,_e1058,-0.65f);
ink_1=_e1061.w;
let _e1064=tint_1;
selected=(_e1064.x>0.5f);
let _e1069=selected;
if _e1069{
local_33=vec3f(0.37f,0.99f,0.82f);
}
else{
local_33=vec3f(0.017f,0.15f,0.214f);
}
let _e1079=local_33;
panel=_e1079;
let _e1081=selected;
if _e1081{
local_34=vec3f(0.006f,0.074f,0.096f);
}
else{
local_34=vec3f(0.93f,0.97f,0.98f);
}
let _e1091=local_34;
text=_e1091;
let _e1093=panel;
let _e1094=text;
let _e1095=ink_1;
let _e1100=global.fill;
let _e1105=global.beam;
let _e1107=sunlight;
c_8=(mix(_e1093,_e1094,vec3(_e1095))*((vec3(0.88f)+(0.17f*_e1100))+((0.16f*_e1105)*_e1107)));
}
}
else{
let _e1111=kind_1;
if(_e1111==27i){
{
let _e1115=point_1;
let _e1117=point_1;
let _e1122=point_1;
let _e1125=global.time;
let _e1130=textureSample(grain_t,grain_s,vec2f((0.15f*(_e1115.x+_e1117.z)),((0.026f*_e1122.y)+(_e1125*0.17f))));
foam=_e1130.x;
let _e1143=foam;
let _e1147=global.fill;
let _e1149=global.beam;
c_8=(mix(vec3f(0.17f,0.46f,0.6f),vec3f(0.96f,0.99f,1f),vec3(smoothstep(0.28f,0.72f,_e1143)))*(_e1147+(0.37f*_e1149)));
}
}
else{
{
let _e1153=N_1;
n_6=normalize(_e1153);
let _e1156=n_6;
let _e1157=global.light;
dotL=dot(_e1156,_e1157);
let _e1161=dotL;
facing_9=max(0f,_e1161);
let _e1164=sunlight;
let _e1165=d_10;
let _e1166=kind_1;
let _e1169=kind_1;
if((_e1166==0i)||(_e1169==11i)){
local_35=0.16f;
}
else{
let _e1174=facing_9;
local_35=_e1174;
}
let _e1176=local_35;
let _e1177=visibility(_e1165,_e1176);
lit_7=(_e1164*_e1177);
let _e1182=v_17;
let _e1183=n_6;
fresnel_2=pow((1f-min(1f,abs(dot(_e1182,_e1183)))),3f);
let _e1191=v_17;
let _e1192=n_6;
let _e1194=global.light;
spec=max(dot(reflect(_e1191,_e1192),_e1194),0f);
let _e1205=kind_1;
let _e1208=kind_1;
if((_e1205==3i)||(_e1208==4i)){
{
let _e1212=kind_1;
let _e1215=d_10;
if((_e1212==4i)&&(_e1215<299f)){
discard;
}
let _e1220=d_10;
let _e1224=land((&n_6),_e1220,(&material_3));
c_8=_e1224;
let _e1226=n_6;
let _e1227=global.light;
facing_9=max(0f,dot(_e1226,_e1227));
let _e1230=global.season;
if(_e1230==1f){
let _e1233=c_8;
c_8=(_e1233*vec3f(1.18f,0.915f,0.77f));
}
let _e1239=global.season;
if(_e1239==2f){
{
let _e1242=point_1;
let _e1246=point_1;
let _e1252=noise2_(((_e1242.xz*0.014f)+vec2((_e1246.y*0.024f))));
drift_3=_e1252;
let _e1254=point_1;
let _e1256=global.snowRise;
let _e1259=drift_3;
level=((_e1254.y-_e1256)+(124f*(_e1259-0.5f)));
let _e1267=n_6;
let _e1270=drift_3;
let _e1278=level;
cover=(smoothstep(0.68f,0.99f,(_e1267.y+(0.21f*(_e1270-0.5f))))*smoothstep(235f,485f,_e1278));
let _e1282=c_8;
let _e1289=drift_3;
let _e1293=cover;
c_8=mix(_e1282,(vec3f(0.748f,0.829f,0.91f)*(0.78f+(0.39f*_e1289))),vec3((_e1293*0.94f)));
let _e1298=material_3;
let _e1302=cover;
material_3=mix(_e1298,vec2f(0.79f,0.018f),vec2(_e1302));
}
}
let _e1305=global.season;
if(_e1305==3f){
let _e1308=c_8;
c_8=(_e1308*vec3f(0.98f,1.075f,1.05f));
}
}
}
else{
let _e1314=kind_1;
let _e1317=kind_1;
let _e1321=kind_1;
if(((_e1314==5i)||(_e1317==32i))||(_e1321==39i)){
{
let _e1325=v_17;
let _e1326=n_6;
let _e1329=asphalt(_e1325,_e1326,(&worn_3));
c_8=_e1329;
}
}
else{
let _e1330=kind_1;
if(_e1330==29i){
{
let _e1333=uv_1;
block=(_e1333*vec2f(4.7f,6.8f));
let _e1341=block;
let _e1342=fwidth(_e1341);
blur_2=smoothstep(0.3f,1f,length(_e1342));
let _e1347=block;
let _e1350=block;
let _e1352=floor(_e1350.y);
block.x=(_e1347.x+(0.5f*(_e1352-(floor((_e1352/2f))*2f))));
let _e1360=block;
edge_4=abs(((fract(_e1360)*2f)-vec2(1f)));
let _e1371=edge_4;
let _e1372=edge_4;
let _e1374=edge_4;
joint=smoothstep(0.74f,1.02f,length(((_e1371*_e1372)*_e1374)));
let _e1379=block;
let _e1383=noise2_((floor(_e1379)*0.019f));
stone_2=_e1383;
let _e1393=stone_2;
paving=mix(vec3f(0.236f,0.223f,0.21f),vec3f(0.525f,0.515f,0.472f),vec3(_e1393));
let _e1397=paving;
let _e1400=joint;
let _e1408=blur_2;
c_8=mix((_e1397*(1f-(0.4f*_e1400))),vec3f(0.338f,0.331f,0.314f),vec3(_e1408));
let _e1411=c_8;
let _e1414=point_1;
let _e1418=noise2_((_e1414.xz*0.28f));
c_8=(_e1411*(0.78f+(0.38f*_e1418)));
let _e1422=uv_1;
border=abs((abs(_e1422.x)-3.72f));
let _e1429=c_8;
let _e1430=c_8;
let _e1433=border;
let _e1436=uv_1;
let _e1438=fwidth(_e1436.x);
let _e1440=band_2(_e1433,0.19f,max(0.018f,_e1438));
c_8=mix(_e1429,(_e1430*1.44f),vec3(_e1440));
}
}
else{
let _e1443=kind_1;
if(_e1443==20i){
{
let _e1446=point_1;
let _e1450=textureSample(grain_t,grain_s,(_e1446.xz*0.17f));
grit_3=_e1450;
let _e1461=grit_3;
let _e1465=grit_3;
c_8=mix(vec3f(0.288f,0.212f,0.159f),vec3f(0.84f,0.73f,0.51f),vec3(((0.6f*_e1461.x)+(0.4f*_e1465.y))));
let _e1471=uv_1;
let _e1477=grit_3;
track=abs(((abs(_e1471.x)-1.73f)+(0.09f*(_e1477.x-0.5f))));
let _e1485=c_8;
let _e1490=track;
c_8=(_e1485*(0.78f+(0.22f*smoothstep(0.08f,0.45f,abs((_e1490-0.64f))))));
let _e1498=c_8;
let _e1503=uv_1;
let _e1508=grit_3;
c_8=(_e1498*(1f+((0.26f*smoothstep(3.04f,4.37f,abs(_e1503.x)))*(_e1508.x-0.26f))));
}
}
else{
let _e1515=kind_1;
if(_e1515==16i){
{
let _e1518=uv_1;
y_2=(_e1518.y*4.4f);
let _e1523=uv_1;
let _e1527=y_2;
wood=vec2f((_e1523.x*0.022f),(_e1527*0.18f));
let _e1534=y_2;
let _e1535=fwidth(_e1534);
grainWidth=max(0.01f,(0.5f*_e1535));
let _e1540=grainWidth;
let _e1543=grainWidth;
let _e1545=y_2;
let _e1554=grainWidth;
joint_1=mix(smoothstep((0.039f-_e1540),(0.056f+_e1543),abs((fract(_e1545)-0.5f))),0.92f,smoothstep(0.08f,0.42f,_e1554));
let _e1566=wood;
let _e1567=noise2_(_e1566);
c_8=mix(vec3f(0.349f,0.273f,0.231f),vec3f(0.71f,0.59f,0.436f),vec3(_e1567));
let _e1570=c_8;
let _e1573=joint_1;
let _e1577=wood;
let _e1578=textureSample(grain_t,grain_s,_e1577);
c_8=(_e1570*((0.58f+(0.36f*_e1573))+(0.16f*_e1578.y)));
let _e1583=c_8;
let _e1588=uv_1;
c_8=(_e1583*(1f-(0.35f*smoothstep(3.45f,4.48f,abs(_e1588.x)))));
let _e1595=uv_1;
let _e1602=uv_1;
let _e1604=fwidth(_e1602.x);
let _e1606=band_2((abs(_e1595.x)-3.66f),0.103f,max(0.01f,_e1604));
strip_1=_e1606;
let _e1608=c_8;
let _e1613=strip_1;
let _e1614=joint_1;
c_8=mix(_e1608,vec3f(0.852f,0.737f,0.451f),vec3(((_e1613*_e1614)*0.81f)));
}
}
else{
let _e1620=kind_1;
if(_e1620==10i){
{
let _e1623=point_1;
let _e1625=n_6;
let _e1627=n_6;
let _e1634=point_1;
tiles=vec2f((dot(_e1623.xz,vec2f(_e1625.z,-(_e1627.x)))*4.3f),(_e1634.y*6f));
let _e1642=tiles;
let _e1644=fwidth(_e1642.y);
lines=smoothstep(0.27f,1.7f,_e1644);
let _e1647=tiles;
tile=fract(_e1647);
let _e1650=c_8;
let _e1655=tile;
let _e1663=tile;
let _e1669=lines;
c_8=(_e1650*mix(((0.59f+(0.21f*smoothstep(0f,0.21f,_e1655.x)))+(0.21f*smoothstep(0.03f,0.31f,_e1663.y))),0.94f,_e1669));
}
}
else{
let _e1672=kind_1;
if(_e1672==11i){
{
let _e1675=c_8;
let _e1678=point_1;
let _e1685=point_1;
let _e1689=noise2_(((_e1678.xz*0.041f)+(vec2f(0.26f,0.08f)*_e1685.y)));
c_8=(_e1675*(0.92f+(0.12f*_e1689)));
}
}
else{
let _e1693=kind_1;
if(_e1693==63i){
{
let _e1696=uv_1;
block_1=(_e1696*vec2f(1.23f,2.78f));
let _e1704=block_1;
let _e1705=fwidth(_e1704);
blur_3=smoothstep(0.16f,0.94f,length(_e1705));
let _e1710=block_1;
let _e1713=block_1;
let _e1715=floor(_e1713.y);
block_1.x=(_e1710.x+(0.5f*(_e1715-(floor((_e1715/2f))*2f))));
let _e1723=block_1;
let _e1727=noise2_((floor(_e1723)*0.074f));
chip=_e1727;
let _e1729=block_1;
joint_2=abs((fract(_e1729)-vec2(0.5f)));
let _e1738=joint_2;
let _e1740=joint_2;
seam_1=smoothstep(0.437f,0.49f,max(_e1738.x,_e1740.y));
let _e1745=c_8;
let _e1748=chip;
let _e1752=seam_1;
let _e1756=blur_3;
let _e1760=point_1;
let _e1764=noise2_((_e1760.xz*0.17f));
c_8=(_e1745*(mix(((0.72f+(0.54f*_e1748))-(0.29f*_e1752)),0.94f,_e1756)*(0.76f+(0.46f*_e1764))));
let _e1769=c_8;
let _e1773=global.roadFilm;
let _e1780=uv_1;
c_8=(_e1769*(1f-((0.22f+(0.32f*_e1773.x))*(1f-smoothstep(0.06f,0.52f,_e1780.y)))));
}
}
else{
let _e1787=kind_1;
if(_e1787==19i){
{
let _e1790=point_1;
let _e1794=point_1;
let _e1799=point_1;
let _e1801=point_1;
let _e1806=point_1;
rock=vec2f(((_e1790.x*0.94f)+(_e1794.z*0.34f)),((_e1799.y+(_e1801.x*0.21f))-(_e1806.z*0.47f)));
let _e1813=rock;
let _e1816=textureSample(grain_t,grain_s,(_e1813*0.016f));
grainRock=_e1816;
let _e1818=rock;
let _e1821=grainRock;
let _e1827=textureSample(grain_t,grain_s,((_e1818*0.19f)+vec2((_e1821.x*0.063f))));
grit_4=_e1827;
let _e1829=rock;
let _e1833=grainRock;
let _e1839=grit_4;
cleft=abs((fract((((_e1829.y*0.81f)+(_e1833.x*1.71f))+(0.23f*_e1839.x)))-0.5f));
let _e1848=c_8;
bare=_e1848;
let _e1850=c_8;
let _e1853=grainRock;
let _e1858=grit_4;
let _e1866=cleft;
c_8=(_e1850*(((0.41f+(0.86f*_e1853.y))+(0.57f*_e1858.x))-(0.23f*(1f-smoothstep(0.01f,0.11f,_e1866)))));
let _e1874=c_8;
let _e1876=c_8;
sandstone=smoothstep(0.12f,0.26f,(_e1874.x-_e1876.z));
let _e1881=sandstone;
if(_e1881>0f){
{
let _e1884=point_1;
let _e1887=grainRock;
h_6=(_e1884.y+(0.9f*(_e1887.x-0.5f)));
let _e1894=h_6;
let _e1899=point_1;
let _e1904=noise2_(vec2f((_e1894*0.36f),(3.7f+(0.004f*_e1899.x))));
bed_1=_e1904;
let _e1906=h_6;
let _e1911=point_1;
let _e1916=noise2_(vec2f((_e1906*2.3f),(7.1f+(0.01f*_e1911.z))));
thin=_e1916;
let _e1928=bed_1;
tone=mix(vec3f(1.14f,0.98f,0.86f),vec3f(0.8f,0.56f,0.46f),vec3(smoothstep(0.3f,0.7f,_e1928)));
let _e1933=tone;
let _e1936=thin;
let _e1940=h_6;
let _e1943=fwidth((_e1940*2.3f));
tone=(_e1933*(0.92f+(0.16f*mix(_e1936,0.5f,smoothstep(0.15f,0.6f,_e1943)))));
let _e1949=tone;
let _e1952=grit_4;
let _e1957=grainRock;
tone=(_e1949*(0.66f+((0.62f*_e1952.x)*(0.6f+(0.8f*_e1957.y)))));
let _e1967=n_6;
wall_4=(1f-smoothstep(0.35f,0.8f,_e1967.y));
let _e1974=point_1;
let _e1982=h_6;
let _e1986=textureSample(grain_t,grain_s,vec2f((dot(_e1974.xz,vec2f(0.71f,0.71f))*0.021f),(_e1982*0.0011f)));
varnish=smoothstep(0.5f,0.78f,_e1986.x);
let _e1990=tone;
let _e1993=varnish;
let _e1995=wall_4;
tone=(_e1990*(1f-((0.42f*_e1993)*_e1995)));
let _e1999=tone;
let _e2006=n_6;
tone=mix(_e1999,vec3f(1.16f,1.06f,0.92f),vec3((smoothstep(0.75f,0.95f,_e2006.y)*0.6f)));
let _e2013=c_8;
let _e2014=bare;
let _e2015=tone;
let _e2017=sandstone;
c_8=mix(_e2013,(_e2014*_e2015),vec3(_e2017));
}
}
let _e2020=n_6;
let _e2023=grainRock;
let _e2030=grit_4;
adhesion=((_e2020.y+(0.76f*(_e2023.x-0.5f)))+(0.4f*(_e2030.y-0.5f)));
let _e2039=adhesion;
let _e2043=point_1;
let _e2045=global.snowRise;
let _e2048=grainRock;
cap=(smoothstep(0.46f,0.92f,_e2039)*smoothstep(1310f,1910f,((_e2043.y-_e2045)+(230f*(_e2048.y-0.5f)))));
let _e2057=c_8;
let _e2064=grit_4;
let _e2069=cap;
c_8=mix(_e2057,(vec3f(0.717f,0.797f,0.895f)*(0.77f+(0.48f*_e2064.x))),vec3(_e2069));
let _e2072=global.roadFilm;
let _e2075=cap;
let _e2080=grainRock;
damp_1=((_e2072.x*(1f-_e2075))*(0.76f-(0.38f*_e2080.x)));
let _e2086=cap;
let _e2087=damp_1;
let _e2088=grit_4;
let _e2090=mineral(_e2086,_e2087,_e2088.x);
material_3=_e2090;
let _e2091=c_8;
let _e2094=damp_1;
c_8=(_e2091*(1f-(0.34f*_e2094)));
}
}
else{
let _e2098=kind_1;
if(_e2098==33i){
{
let _e2109=uv_1;
let _e2110=numberInk(_e2109);
c_8=mix(vec3f(0.989f,0.983f,0.923f),vec3f(0.045f,0.069f,0.103f),vec3(_e2110));
let _e2113=uv_1;
if(_e2113.y>0.9f){
c_8=vec3f(0.98f,0.32f,0.09f);
}
}
}
else{
let _e2121=kind_1;
if(_e2121==36i){
{
let _e2128=uv_1;
link=(0.34f+(0.83f*smoothstep(0.07f,0.21f,abs((fract(_e2128.x)-0.5f)))));
let _e2138=c_8;
let _e2139=link;
let _e2143=uv_1;
let _e2145=fwidth(_e2143.x);
c_8=(_e2138*mix(_e2139,0.93f,smoothstep(0.19f,0.5f,_e2145)));
}
}
else{
let _e2149=kind_1;
if(_e2149==17i){
{
let _e2152=actors[actorSlot()].kitIndex;
style_1=_e2152;
let _e2154=uv_1;
let _e2157=uv_1;
diagonal=(_e2154.y+(0.55f*_e2157.x));
let _e2162=uv_1;
let _e2165=uv_1;
chevron=(_e2162.y+(0.68f*abs(_e2165.x)));
let _e2175=actors[actorSlot()].trim;
let _e2177=actors[actorSlot()].trim;
ink_2=mix(vec3f(0.049f,0.068f,0.133f),_e2175.xyz,vec3(_e2177.w));
let _e2182=style_1;
if(_e2182==1f){
let _e2185=c_8;
let _e2186=ink_2;
let _e2190=uv_1;
c_8=mix(_e2185,_e2186,vec3(((1f-smoothstep(0.04f,0.047f,abs((_e2190.y-0.065f))))*0.9f)));
}
let _e2201=style_1;
if(_e2201==2f){
let _e2204=c_8;
let _e2205=ink_2;
let _e2209=uv_1;
c_8=mix(_e2204,_e2205,vec3(smoothstep(-0.003f,0.003f,_e2209.x)));
}
let _e2214=style_1;
if(_e2214==3f){
let _e2217=c_8;
let _e2218=ink_2;
let _e2222=diagonal;
c_8=mix(_e2217,_e2218,vec3((0.76f*smoothstep(0.01f,0.02f,sin((_e2222*51f))))));
}
let _e2230=style_1;
if(_e2230==4f){
{
let _e2233=ink_2;
let _e2234=c_8;
let _e2237=chevron;
c_8=mix(_e2233,_e2234,vec3(smoothstep(0.092f,0.098f,_e2237)));
let _e2241=c_8;
let _e2249=chevron;
c_8=mix(_e2241,vec3f(1f,0.66f,0.17f),vec3((1f-smoothstep(0.009f,0.013f,abs((_e2249-0.124f))))));
}
}
let _e2257=style_1;
if(_e2257==5f){
let _e2260=c_8;
let _e2261=ink_2;
let _e2266=uv_1;
c_8=mix(_e2260,_e2261,vec3((0.92f*(1f-smoothstep(0.19f,0.23f,abs((fract(((_e2266.y*7f)+0.35f))-0.5f)))))));
}
let _e2281=style_1;
if(_e2281==6f){
let _e2284=c_8;
let _e2285=ink_2;
let _e2290=uv_1;
c_8=mix(_e2284,_e2285,vec3((0.94f*smoothstep(0.32f,-0.02f,_e2290.y))));
}
let _e2296=style_1;
if(_e2296==7f){
let _e2299=c_8;
let _e2300=ink_2;
let _e2304=uv_1;
c_8=mix(_e2299,_e2300,vec3((0.92f*smoothstep(0.088f,0.1f,abs(_e2304.x)))));
}
let _e2311=style_1;
if(_e2311==0f){
let _e2314=c_8;
let _e2320=uv_1;
c_8=(_e2314*(0.79f+(0.27f*smoothstep(-0.14f,0.12f,_e2320.y))));
}
}
}
else{
let _e2326=kind_1;
if(_e2326==9i){
{
let _e2329=uv_1;
let _e2331=uv_1;
tip=(_e2329.y*_e2331.y);
let _e2335=c_8;
let _e2338=c_8;
let _e2344=tip;
let _e2349=uv_1;
c_8=(mix((_e2335*0.42f),(_e2338*vec3f(1.12f,1.08f,0.9f)),vec3(_e2344))*(0.9f+(0.2f*_e2349.y)));
let _e2354=c_8;
let _e2357=tip;
let _e2359=point_1;
let _e2360=global.eye;
let _e2363=global.light;
c_8=(_e2354*(1f+((0.6f*_e2357)*pow(max(dot(normalize((_e2359-_e2360)),_e2363),0f),3f))));
}
}
}
}
}
}
}
}
}
}
}
}
}
}
let _e2372=global.fill;
let _e2375=n_6;
let _e2385=n_6;
indirect=((_e2372*(0.77f+(0.23f*_e2375.y)))+(vec3f(0.081f,0.049f,0.018f)*(1f-_e2385.y)));
let _e2391=facing_9;
diffuse=_e2391;
let _e2393=kind_1;
if(_e2393==15i){
let _e2397=dotL;
diffuse=max(0f,((_e2397+0.24f)/1.24f));
}
else{
let _e2403=kind_1;
let _e2406=kind_1;
if((_e2403==14i)||(_e2406==17i)){
let _e2411=dotL;
diffuse=max(0f,((_e2411+0.12f)/1.12f));
}
}
let _e2417=lit_7;
let _e2419=global.weather;
lit_7=(_e2417*(1f-(_e2419.x*0.69f)));
let _e2425=c_8;
let _e2426=indirect;
let _e2427=lit_7;
let _e2428=diffuse;
let _e2430=global.beam;
c_8=(_e2425*(_e2426+((_e2427*_e2428)*_e2430)));
let _e2434=global.detailLevel;
let _e2437=kind_1;
let _e2440=kind_1;
let _e2444=kind_1;
if((_e2434>1.5f)&&(((_e2437==3i)||(_e2440==4i))||(_e2444==19i))){
{
let _e2450=global.ranges;
let _e2454=d_10;
gloss=(1f-(_e2450.y*smoothstep(18f,80f,_e2454)));
let _e2459=gloss;
if(_e2459>0f){
let _e2462=c_8;
let _e2463=c_8;
let _e2464=n_6;
let _e2465=v_17;
let _e2466=facing_9;
let _e2467=lit_7;
let _e2468=material_3;
let _e2469=haze_11;
let _e2470=rockLight(_e2463,_e2464,_e2465,_e2466,_e2467,_e2468,_e2469);
let _e2471=gloss;
c_8=mix(_e2462,_e2470,vec3(_e2471));
}
}
}
let _e2474=kind_1;
let _e2477=kind_1;
let _e2481=kind_1;
let _e2485=kind_1;
let _e2489=kind_1;
let _e2493=kind_1;
roadway=((((((_e2474==5i)||(_e2477==16i))||(_e2481==20i))||(_e2485==29i))||(_e2489==32i))||(_e2493==39i));
let _e2498=roadway;
let _e2499=global.roadFilm;
let _e2501=global.roadFilm;
if(_e2498&&(max(_e2499.x,_e2501.y)>0.001f)){
{
let _e2507=n_6;
let _e2508=lit_7;
let _e2509=worn_3;
let _e2510=roadMoisture(_e2507,_e2508,_e2509);
moisture=_e2510;
let _e2512=moisture;
filmWater=_e2512.x;
let _e2515=moisture;
pool_1=_e2515.y;
let _e2518=moisture;
wet_3=_e2518.z;
let _e2521=v_17;
let _e2522=n_6;
r_4=reflect(_e2521,_e2522);
let _e2525=haze_11;
let _e2526=global.sky;
let _e2529=r_4;
reflection_2=mix(_e2525,_e2526,vec3(smoothstep(0f,0.44f,_e2529.y)));
let _e2535=pool_1;
let _e2538=d_10;
let _e2542=global.ranges;
if(((_e2535>0.02f)&&(_e2538<75f))&&(_e2542.w<1f)){
{
let _e2548=point_1;
let _e2553=global.time;
let _e2558=textureSample(grain_t,grain_s,((_e2548.xz*0.24f)+vec2f(0f,(_e2553*0.085f))));
let _e2564=global.weather;
let _e2566=global.weather;
let _e2571=global.roadFilm;
ripple=(((0.038f*(_e2558.zw-vec2(0.5f)))*(_e2564.x-_e2566.z))*(1f-_e2571.y));
let _e2576=v_17;
let _e2577=n_6;
let _e2578=ripple;
let _e2581=ripple;
r_4=reflect(_e2576,normalize((_e2577+vec3f(_e2578.x,0f,_e2581.y))));
let _e2587=point_1;
let _e2588=r_4;
let _e2589=cloudUV(_e2587,_e2588);
q_11=_e2589;
let _e2591=r_4;
let _e2593=haze_11;
let _e2594=environment(_e2591,0.073f,_e2593);
reflected_1=_e2594;
let _e2598=q_11;
let _e2599=cloudCover(_e2598);
let _e2603=r_4;
clouds_2=(smoothstep(0.45f,0.66f,_e2599)*smoothstep(0.09f,0.43f,_e2603.y));
let _e2608=reflection_2;
let _e2609=reflected_1;
let _e2610=haze_11;
let _e2611=clouds_2;
let _e2614=pool_1;
let _e2616=global.ranges;
reflection_2=mix(_e2608,mix(_e2609,_e2610,vec3(_e2611)),vec3((_e2614*(1f-_e2616.w))));
}
}
let _e2622=c_8;
let _e2624=wet_3;
let _e2629=reflection_2;
let _e2630=wet_3;
let _e2633=fresnel_2;
let _e2637=pool_1;
c_8=mix((_e2622*(1f-(_e2624*0.37f))),_e2629,vec3((_e2630*((0.04f+(0.61f*_e2633))+(0.26f*_e2637)))));
let _e2643=global.roadFilm;
if(_e2643.y>0.01f){
{
let _e2655=point_1;
frostUV=(mat2x2f(vec2f(0.8f,0.6f),vec2f(-0.6f,0.8f))*_e2655.xz);
let _e2660=frostUV;
let _e2665=noise2_((_e2660*vec2f(0.067f,0.034f)));
let _e2668=point_1;
let _e2672=noise2_((_e2668.xz*0.173f));
frost_1=((0.68f*_e2665)+(0.32f*_e2672));
let _e2678=frost_1;
let _e2680=filmWater;
crust_1=smoothstep(0.38f,0.78f,(_e2678+(0.16f*_e2680)));
let _e2685=c_8;
let _e2690=global.fill;
let _e2692=lit_7;
let _e2694=global.beam;
let _e2698=global.roadFilm;
let _e2700=crust_1;
let _e2703=global.shelter;
c_8=mix(_e2685,(vec3f(0.75f,0.86f,0.97f)*(_e2690+((0.24f*_e2692)*_e2694))),vec3((((_e2698.y*_e2700)*(1f-_e2703))*0.42f)));
}
}
let _e2712=filmWater;
alpha_2=mix(0.24f,0.12f,_e2712);
let _e2715=alpha_2;
let _e2717=pool_1;
alpha_2=mix(_e2715,0.047f,_e2717);
let _e2719=n_6;
let _e2720=global.light;
let _e2721=v_17;
let _e2725=global.light;
let _e2726=v_17;
let _e2728=global.light;
let _e2729=v_17;
nh_5=clamp((dot(_e2719,(_e2720-_e2721))*inverseSqrt(max(0.00001f,dot((_e2725-_e2726),(_e2728-_e2729))))),0f,1f);
let _e2740=n_6;
let _e2741=v_17;
nv_5=max(0.06f,abs(dot(_e2740,_e2741)));
let _e2746=alpha_2;
let _e2747=sq(_e2746);
let _e2751=alpha_2;
let _e2752=sq(_e2751);
let _e2754=nh_5;
let _e2755=sq(_e2754);
let _e2758=sq((1f-((1f-_e2752)*_e2755)));
ggx=(_e2747/(3.14159f*_e2758));
let _e2762=nv_5;
let _e2763=alpha_2;
let _e2765=alpha_2;
let _e2767=nv_5;
let _e2771=facing_9;
let _e2773=alpha_2;
let _e2775=alpha_2;
let _e2777=facing_9;
smith_1=(((_e2762/(_e2763+((1f-_e2765)*_e2767)))*_e2771)/(_e2773+((1f-_e2775)*_e2777)));
let _e2782=c_8;
let _e2783=global.glow;
let _e2784=lit_7;
let _e2786=wet_3;
let _e2791=fresnel_2;
let _e2794=ggx;
let _e2796=smith_1;
let _e2799=nv_5;
c_8=(_e2782+(((_e2783*_e2784)*_e2786)*min(0.94f,((((0.019f+(0.16f*_e2791))*_e2794)*_e2796)/(4f*_e2799)))));
}
}
let _e2805=global.weather;
let _e2809=kind_1;
let _e2812=kind_1;
let _e2816=roadway;
if((_e2805.z>0.01f)&&(((_e2809==3i)||(_e2812==4i))||_e2816)){
{
let _e2819=global.weather;
let _e2823=n_6;
layer_1=(_e2819.z*smoothstep(0.36f,0.92f,_e2823.y));
let _e2828=roadway;
if _e2828{
let _e2829=layer_1;
let _e2832=uv_1;
layer_1=(_e2829*smoothstep(2.4f,4.6f,abs(_e2832.x)));
}
let _e2837=kind_1;
if(_e2837==39i){
let _e2840=layer_1;
let _e2843=tint_1;
layer_1=(_e2840*smoothstep(1f,8f,abs(_e2843.z)));
}
let _e2848=point_1;
let _e2852=point_1;
let _e2858=noise2_(((_e2848.xz*0.057f)+vec2((_e2852.y*0.029f))));
drift_4=_e2858;
let _e2860=roadway;
if _e2860{
let _e2863=drift_4;
local_36=smoothstep(0.32f,0.63f,_e2863);
}
else{
local_36=0.5f;
}
let _e2867=local_36;
bank_1=_e2867;
let _e2869=c_8;
let _e2875=lit_7;
let _e2876=global.beam;
let _e2882=global.fill;
let _e2889=drift_4;
let _e2893=layer_1;
let _e2896=bank_1;
c_8=mix(_e2869,((vec3f(0.82f,0.88f,0.95f)*((vec3(0.31f)+((_e2875*_e2876)*0.31f))+(_e2882*0.51f)))*(0.74f+(0.44f*_e2889))),vec3((_e2893*(0.74f+(0.26f*_e2896)))));
}
}
let _e2902=roadway;
let _e2903=d_10;
if(_e2902&&(_e2903<75f)){
{
let _e2907=point_1;
let _e2909=global.headlamp;
delta=(_e2907.xz-_e2909.xy);
let _e2913=delta;
let _e2914=global.headlamp;
let _e2918=n_6;
along_2=(dot(_e2913,_e2914.zw)/max(0.65f,_e2918.y));
let _e2923=delta;
let _e2924=global.headlamp;
let _e2927=global.headlamp;
across_3=abs(dot(_e2923,vec2f(-(_e2924.w),_e2927.z)));
let _e2933=along_2;
let _e2937=along_2;
axle_1=min(abs((_e2933+0.428f)),abs((_e2937-0.582f)));
let _e2946=across_3;
let _e2949=sq((_e2946*9f));
let _e2950=axle_1;
let _e2953=sq((_e2950*5.3f));
contact=(1f-smoothstep(0f,1f,(_e2949+_e2953)));
let _e2961=across_3;
let _e2964=sq((_e2961*1.85f));
let _e2965=along_2;
let _e2968=sq((_e2965*0.83f));
ambient_1=(1f-smoothstep(0f,1f,(_e2964+_e2968)));
let _e2973=c_8;
let _e2976=ambient_1;
let _e2980=contact;
c_8=(_e2973*((1f-(0.21f*_e2976))-(0.54f*_e2980)));
let _e2984=global.roadFilm;
let _e2988=along_2;
let _e2993=along_2;
let _e2998=across_3;
if((((_e2984.x>0.01f)&&(_e2988< -0.22f))&&(_e2993> -4.5f))&&(_e2998<2f)){
{
let _e3002=global.headlamp;
let _e3005=global.headlamp;
let _e3008=n_6;
let _e3013=n_6;
lamp=((_e3002.xy-((0.233f*_e3005.zw)*_e3008.y))-(0.874f*_e3013.xz));
let _e3018=global.eye;
let _e3020=lamp;
ray_3=(_e3018.xz-_e3020);
let _e3025=global.eye;
let _e3026=point_1;
let _e3028=n_6;
t_4=(0.874f/(max(0.04f,dot((_e3025-_e3026),_e3028))+0.874f));
let _e3035=point_1;
let _e3037=lamp;
let _e3038=t_4;
let _e3039=ray_3;
shift=(_e3035.xz-(_e3037+(_e3038*_e3039)));
let _e3044=ray_3;
let _e3046=ray_3;
let _e3047=ray_3;
axis_1=(_e3044*inverseSqrt(max(0.001f,dot(_e3046,_e3047))));
let _e3054=global.headlamp;
let _e3057=axis_1;
behind=max(0f,dot(-(_e3054.zw),_e3057));
let _e3063=point_1;
let _e3067=noise2_((_e3063.xz*0.19f));
spread_1=smoothstep(0.14f,0.86f,_e3067);
let _e3070=shift;
let _e3071=axis_1;
let _e3074=axis_1;
width_1=abs(dot(_e3070,vec2f(-(_e3071.y),_e3074.x)));
let _e3083=width_1;
let _e3085=shift;
let _e3086=axis_1;
streak_2=(1f-smoothstep(0f,0.21f,(_e3083+(0.18f*abs(dot(_e3085,_e3086))))));
let _e3094=global.roadFilm;
let _e3097=global.shelter;
let _e3100=spread_1;
let _e3102=streak_2;
let _e3104=behind;
strength=((((_e3094.x*(1f-_e3097))*_e3100)*_e3102)*_e3104);
let _e3107=c_8;
let _e3112=strength;
let _e3116=global.twilight;
let _e3120=global.weather;
c_8=(_e3107+((vec3f(0.58f,0.042f,0.008f)*_e3112)*((0.21f+(0.69f*_e3116))+(0.1f*_e3120.x))));
}
}
let _e3126=global.shelter;
let _e3130=global.sky;
let _e3132=global.sky;
night_1=max(_e3126,(1f-smoothstep(0.09f,0.44f,(_e3130.x+_e3132.y))));
let _e3142=across_3;
let _e3143=along_2;
let _e3151=along_2;
let _e3157=along_2;
cone=(((1f-smoothstep(0.04f,0.29f,(_e3142/max(_e3143,1f))))*smoothstep(0.8f,4f,_e3151))*(1f-smoothstep(12f,34f,_e3157)));
let _e3162=c_8;
let _e3167=cone;
let _e3169=night_1;
c_8=(_e3162+((vec3f(0.37f,0.406f,0.45f)*_e3167)*_e3169));
}
}
let _e3172=kind_1;
let _e3175=global.twilight;
if((_e3172==11i)&&(_e3175>0.35f)){
let _e3179=c_8;
let _e3180=global.glow;
let _e3183=point_1;
let _e3191=global.twilight;
c_8=(_e3179+((_e3180*(0.16f+(0.21f*cos((_e3183.y*1.63f)))))*_e3191));
}
let _e3194=kind_1;
if(_e3194==23i){
let _e3197=c_8;
let _e3198=tint_1;
let _e3200=global.twilight;
c_8=(_e3197+(_e3198*(0.46f+(_e3200*1.8f))));
}
let _e3206=kind_1;
let _e3209=uv_1;
if((_e3206==41i)&&(_e3209.y>2f)){
{
let _e3214=uv_1;
let _e3219=uv_1;
flame=(_e3214.x*(1f-smoothstep(4f,25f,_e3219.y)));
let _e3225=c_8;
let _e3226=tint_1;
let _e3233=flame;
let _e3235=global.twilight;
c_8=(_e3225+((_e3226*vec3f(1f,0.646f,0.3f))*(0.19f+(_e3233*(0.57f+(_e3235*1.73f))))));
}
}
let _e3243=kind_1;
if(_e3243==40i){
{
let _e3246=uv_1;
radius_5=length(_e3246);
let _e3249=radius_5;
if(_e3249>0.99f){
discard;
}
let _e3253=radius_5;
let _e3254=fwidth(_e3253);
edge_5=max(0.012f,_e3254);
let _e3257=uv_1;
handle=(abs((length((_e3257-vec2f(0.358f,-0.088f)))-0.151f))-0.047f);
let _e3270=uv_1;
let _e3283=uv_1;
cup=max((length(((_e3270-vec2f(-0.05f,0.066f))*vec2f(1f,0.92f)))-0.419f),(_e3283.y-0.065f));
let _e3289=uv_1;
let _e3294=uv_1;
base_4=max((abs(_e3289.x)-0.529f),(abs((_e3294.y+0.479f))-0.047f));
let _e3303=uv_1;
let _e3310=uv_1;
let _e3315=uv_1;
let _e3321=((_e3310.x+0.108f)+(0.037f*sin((_e3315.y*13f))));
steam_1=max((abs((_e3303.y-0.402f))-0.191f),(abs(((_e3321-(floor((_e3321/0.219f))*0.219f))-0.109f))-0.036f));
let _e3334=steam_1;
let _e3335=uv_1;
steam_1=max(_e3334,(abs(_e3335.x)-0.321f));
let _e3341=handle;
let _e3342=cup;
let _e3344=steam_1;
let _e3345=base_4;
ink_3=min(min(_e3341,_e3342),min(_e3344,_e3345));
let _e3350=edge_5;
let _e3352=edge_5;
let _e3353=ink_3;
let _e3354=radius_5;
white=(1f-smoothstep(-(_e3350),_e3352,min(_e3353,(abs((_e3354-0.864f))-0.036f))));
let _e3364=c_8;
let _e3365=tint_1;
let _e3374=global.twilight;
let _e3379=white;
c_8=mix((_e3364+(_e3365*0.25f)),(vec3f(1f,0.937f,0.812f)*(1.2f+(_e3374*0.95f))),vec3(_e3379));
}
}
let _e3382=kind_1;
if(_e3382==28i){
let _e3385=c_8;
let _e3386=tint_1;
let _e3389=global.twilight;
c_8=(_e3385+(_e3386*(0.16f+(0.22f*_e3389))));
}
let _e3394=kind_1;
if(_e3394==24i){
{
let _e3397=point_1;
let _e3399=n_6;
let _e3401=n_6;
let _e3408=point_1;
tile_1=vec2f((dot(_e3397.xz,vec2f(_e3399.z,-(_e3401.x)))*0.38f),(_e3408.y*0.32f));
let _e3414=tile_1;
cell_1=floor(_e3414);
let _e3417=tile_1;
f_1=fract(_e3417);
let _e3420=cell_1;
let _e3429=textureSampleBias(grain_t,grain_s,((_e3420+vec2(0.5f))/vec2(512f)),-8f);
seed=_e3429;
let _e3431=tile_1;
let _e3432=fwidth(_e3431);
aa_6=(_e3432+vec2(0.002f));
let _e3439=aa_6;
let _e3442=f_1;
let _e3445=f_1;
mullion=smoothstep(0.035f,(0.035f+_e3439.x),min(_e3442.x,(1f-_e3445.x)));
let _e3453=aa_6;
let _e3456=f_1;
let _e3461=aa_6;
let _e3465=f_1;
spandrel=(smoothstep(0.22f,(0.22f+_e3453.y),_e3456.y)*smoothstep(0.02f,(0.02f+_e3461.y),(1f-_e3465.y)));
let _e3471=mullion;
let _e3472=spandrel;
pane=(_e3471*_e3472);
let _e3475=n_6;
let _e3478=n_6;
along_3=normalize(vec3f(_e3475.z,0f,-(_e3478.x)));
let _e3484=n_6;
let _e3485=along_3;
let _e3486=seed;
let _e3498=seed;
gn=normalize(((_e3484+((_e3485*(_e3486.x-0.5f))*0.05f))+((vec3f(0f,1f,0f)*(_e3498.z-0.5f))*0.03f)));
let _e3508=v_17;
let _e3509=gn;
r_5=reflect(_e3508,_e3509);
let _e3515=v_17;
let _e3517=gn;
fr=(0.04f+(0.96f*pow((1f-clamp(dot(-(_e3515),_e3517),0f,1f)),5f)));
let _e3528=r_5;
let _e3530=haze_11;
let _e3531=environment(_e3528,0.04f,_e3530);
reflection_3=(_e3531*vec3f(0.55f,0.66f,0.7f));
let _e3538=reflection_3;
let _e3539=global.glow;
let _e3540=lit_7;
let _e3542=r_5;
let _e3543=global.light;
reflection_3=(_e3538+(((_e3539*_e3540)*pow(max(dot(_e3542,_e3543),0f),600f))*6f));
let _e3554=seed;
let _e3556=seed;
blind=(1f-((_e3554.y*_e3556.y)*0.9f));
let _e3569=seed;
let _e3574=global.fill;
let _e3579=f_1;
room=((vec3f(0.028f,0.032f,0.036f)*(0.6f+(0.8f*_e3569.w)))+((_e3574*0.05f)*smoothstep(0.7f,1f,_e3579.y)));
let _e3585=room;
let _e3590=global.fill;
let _e3597=blind;
let _e3598=blind;
let _e3599=aa_6;
let _e3602=f_1;
let _e3606=seed;
room=mix(_e3585,(vec3f(0.36f,0.35f,0.33f)*((_e3590*0.7f)+vec3(0.25f))),vec3((smoothstep(_e3597,(_e3598+_e3599.y),_e3602.y)*step(0.35f,_e3606.x))));
let _e3613=seed;
enabled=step(0.52f,_e3613.y);
let _e3617=room;
let _e3624=seed;
let _e3629=global.twilight;
let _e3630=enabled;
room=mix(_e3617,(vec3f(1f,0.78f,0.48f)*(0.6f+(0.5f*_e3624.w))),vec3(((_e3629*_e3630)*0.85f)));
let _e3636=room;
let _e3637=reflection_3;
let _e3639=fr;
glass=mix(_e3636,_e3637,vec3(clamp((0.18f+(_e3639*1.3f)),0f,1f)));
let _e3649=c_8;
let _e3657=global.fill;
frame_1=(((_e3649*1.35f)+vec3f(0.03f,0.032f,0.035f))+(_e3657*0.04f));
let _e3662=frame_1;
let _e3663=frame_1;
let _e3666=reflection_3;
let _e3674=f_1;
let _e3680=f_1;
frame_1=mix(_e3662,mix((_e3663*0.55f),(_e3666*0.35f),vec3(0.5f)),vec3((smoothstep(0.06f,0.1f,_e3674.y)*(1f-smoothstep(0.18f,0.22f,_e3680.y)))));
let _e3687=frame_1;
let _e3688=glass;
let _e3689=pane;
c_8=mix(_e3687,_e3688,vec3(_e3689));
}
}
let _e3692=kind_1;
if(_e3692==12i){
{
let _e3695=v_17;
let _e3696=n_6;
r_6=reflect(_e3695,_e3696);
let _e3703=r_6;
let _e3705=haze_11;
let _e3706=environment(_e3703,0.19f,_e3705);
let _e3709=fresnel_2;
glass_1=mix(vec3f(0.047f,0.098f,0.152f),_e3706,vec3((0.49f+(0.45f*_e3709))));
let _e3715=glass_1;
let _e3720=global.twilight;
let _e3723=fresnel_2;
c_8=mix(_e3715,vec3f(1.16f,0.726f,0.281f),vec3((_e3720*(0.81f-(0.31f*_e3723)))));
}
}
let _e3729=kind_1;
if(_e3729==58i){
{
let _e3732=uv_1;
grid=(_e3732*219f);
let _e3736=grid;
let _e3738=fwidth(_e3736.x);
let _e3739=grid;
let _e3741=fwidth(_e3739.y);
width_2=max(_e3738,_e3741);
let _e3745=grid;
let _e3748=grid;
let _e3750=floor(_e3748.y);
grid.x=(_e3745.x+(0.5f*(_e3750-(floor((_e3750/2f))*2f))));
let _e3762=width_2;
let _e3765=grid;
hole=(1f-smoothstep(0.13f,(0.29f+(0.38f*_e3762)),length((fract(_e3765)-vec2(0.5f)))));
let _e3777=width_2;
let _e3782=n_6;
blend=((1f-smoothstep(0.42f,1.06f,_e3777))*smoothstep(0.5f,0.74f,_e3782.y));
let _e3787=c_8;
let _e3788=global.fill;
let _e3791=fresnel_2;
let _e3797=global.glow;
let _e3799=lit_7;
let _e3801=spec;
let _e3808=hole;
let _e3810=blend;
let _e3814=cavity();
c_8=((((_e3787+(_e3788*(0.051f+(0.089f*_e3791))))+(((0.14f*_e3797)*_e3799)*pow(_e3801,14f)))*(1f-((0.83f*_e3808)*_e3810)))*_e3814);
}
}
else{
let _e3816=kind_1;
let _e3819=kind_1;
if((_e3816==56i)||(_e3819==57i)){
{
let _e3823=uv_1;
let _e3825=fwidth(_e3823.x);
pitch=_e3825;
let _e3827=uv_1;
ridge_1=abs((fract(_e3827.x)-0.5f));
let _e3838=pitch;
let _e3841=ridge_1;
seam_2=(1f-smoothstep(0.018f,(0.07f+(0.5f*_e3838)),_e3841));
let _e3848=pitch;
contrast=(1f-smoothstep(0.18f,0.85f,_e3848));
let _e3852=c_8;
let _e3853=global.fill;
let _e3855=fresnel_2;
let _e3858=n_6;
let _e3866=global.glow;
let _e3868=lit_7;
let _e3870=spec;
c_8=(_e3852+((_e3853*((0.086f*_e3855)+(0.038f*max(_e3858.y,0f))))+(((0.084f*_e3866)*_e3868)*pow(_e3870,14f))));
let _e3876=c_8;
let _e3878=contrast;
let _e3881=uv_1;
let _e3887=seam_2;
c_8=(_e3876*(1f+(_e3878*((0.08f*cos((6.2831855f*_e3881.x)))-(0.32f*_e3887)))));
let _e3893=c_8;
let _e3894=cavity();
c_8=(_e3893*_e3894);
}
}
else{
let _e3896=kind_1;
let _e3899=kind_1;
let _e3903=kind_1;
let _e3906=kind_1;
if(((_e3896==8i)||(_e3899==36i))||((_e3903>=42i)&&(_e3906<=47i))){
{
let _e3911=kind_1;
if(_e3911==45i){
{
let _e3914=uv_1;
let _e3918=localPos_1;
tread=((_e3914.y*141f)+(abs(_e3918.x)*520f));
let _e3925=actors[actorSlot()].flutter;
let _e3929=tread;
let _e3930=fwidth(_e3929);
motion=max(_e3925.x,smoothstep(0.8f,3.14f,_e3930));
let _e3934=c_8;
let _e3935=global.fill;
let _e3939=motion;
let _e3942=tread;
let _e3947=fresnel_2;
c_8=(_e3934+(_e3935*((0.052f+((0.036f*(1f-_e3939))*cos(_e3942)))+(0.062f*_e3947))));
let _e3952=c_8;
let _e3954=global.roadFilm;
let _e3957=global.glow;
let _e3959=lit_7;
let _e3961=spec;
c_8=(_e3952+((((0.21f*_e3954.x)*_e3957)*_e3959)*pow(_e3961,22f)));
}
}
else{
{
let _e3966=c_8;
let _e3967=n_6;
let _e3968=v_17;
let _e3969=facing_9;
let _e3970=lit_7;
let _e3971=haze_11;
let _e3972=lacquer(_e3966,_e3967,_e3968,_e3969,_e3970,_e3971);
c_8=_e3972;
let _e3973=kind_1;
let _e3976=kind_1;
if((_e3973==43i)||(_e3976==44i)){
{
let _e3982=uv_1;
let _e3984=actors[actorSlot()].flutter;
moving=smoothstep(0.03f,0.25f,(_e3982.x*_e3984.x));
let _e3989=c_8;
let _e3990=global.fill;
let _e3991=kind_1;
if(_e3991==43i){
local_37=0.46f;
}
else{
local_37=0.29f;
}
let _e3997=local_37;
let _e3999=moving;
let _e4000=kind_1;
if(_e4000==43i){
local_38=0.94f;
}
else{
local_38=0.48f;
}
let _e4006=local_38;
c_8=mix(_e3989,(_e3990*_e3997),vec3((_e3999*_e4006)));
}
}
let _e4010=kind_1;
let _e4013=kind_1;
let _e4017=tint_1;
let _e4022=tint_1;
if((((_e4010==8i)||(_e4013==44i))&&(_e4017.x>0.96f))&&(_e4022.y<0.04f)){
let _e4027=c_8;
c_8=(_e4027+vec3f(0.75f,0.062f,0.01f));
}
}
}
let _e4033=c_8;
let _e4034=cavity();
c_8=(_e4033*_e4034);
}
}
else{
let _e4036=kind_1;
if(_e4036==64i){
{
let _e4039=uv_1;
let _e4042=uv_1;
let _e4048=uv_1;
let _e4052=uv_1;
wisp_1=(((_e4039.x+(0.14f*_e4042.y))+(0.003f*sin(((106f*_e4048.x)+(41f*_e4052.y)))))*1690f);
let _e4065=wisp_1;
let _e4066=fwidth(_e4065);
detail_1=(1f-smoothstep(0.57f,3.73f,_e4066));
let _e4070=c_8;
let _e4073=detail_1;
let _e4075=wisp_1;
let _e4079=wisp_1;
c_8=(_e4070*(0.88f+((0.19f*_e4073)*(sin(_e4075)+(0.52f*sin((0.617f*_e4079)))))));
let _e4087=c_8;
let _e4089=global.glow;
let _e4091=lit_7;
let _e4093=spec;
let _e4098=global.fill;
let _e4100=fresnel_2;
c_8=(_e4087+((((0.037f*_e4089)*_e4091)*pow(_e4093,11f))+((0.055f*_e4098)*_e4100)));
let _e4104=c_8;
let _e4105=cavity();
c_8=(_e4104*_e4105);
}
}
else{
let _e4107=kind_1;
let _e4110=kind_1;
let _e4114=kind_1;
let _e4118=kind_1;
if((((_e4107==14i)||(_e4110==15i))||(_e4114==17i))||(_e4118==33i)){
{
let _e4122=lit_7;
let _e4125=sun_6;
edge_6=(_e4122*(0.42f+(0.76f*_e4125)));
let _e4130=c_8;
let _e4131=fresnel_2;
let _e4133=global.fill;
let _e4136=edge_6;
let _e4138=global.glow;
c_8=(_e4130+(_e4131*((0.098f*_e4133)+((0.184f*_e4136)*_e4138))));
let _e4143=kind_1;
if(_e4143==15i){
{
let _e4146=c_8;
let _e4152=facing_9;
let _e4155=sun_6;
let _e4157=lit_7;
c_8=(_e4146+(((vec3f(0.124f,0.05f,0.036f)*(1f-_e4152))*_e4155)*_e4157));
let _e4160=c_8;
let _e4161=global.glow;
let _e4162=lit_7;
let _e4166=global.weather;
let _e4171=spec;
c_8=(_e4160+(((_e4161*_e4162)*(0.029f+(0.058f*_e4166.x)))*pow(_e4171,17f)));
}
}
else{
{
let _e4176=c_8;
let _e4177=kind_1;
if(_e4177==14i){
local_39=0.028f;
}
else{
local_39=0.052f;
}
let _e4183=local_39;
let _e4184=global.glow;
let _e4186=lit_7;
let _e4188=spec;
c_8=(_e4176+(((_e4183*_e4184)*_e4186)*pow(_e4188,9f)));
let _e4193=kind_1;
if(_e4193==17i){
{
let _e4196=uv_1;
let _e4200=uv_1;
fibre=((_e4196.x*1160f)+(_e4200.y*94f));
let _e4209=fibre;
let _e4210=fwidth(_e4209);
weave=(1f-smoothstep(0.46f,2.73f,_e4210));
let _e4214=uv_1;
let _e4217=uv_1;
let _e4224=uv_1;
let _e4228=uv_1;
let _e4236=actors[actorSlot()].flutter;
crease_1=(((_e4214.y-(0.32f*abs(_e4217.x)))+(0.013f*sin(((28f*_e4224.x)+(13f*_e4228.y)))))+(0.0026f*_e4236.z));
let _e4241=uv_1;
let _e4251=uv_1;
tension=(exp((-(abs((_e4241.y-0.042f)))*25f))+(0.76f*exp((-(abs((_e4251.y-0.23f)))*26f))));
let _e4263=tension;
let _e4268=uv_1;
tension=(_e4263*(0.34f+(0.66f*smoothstep(0.026f,0.11f,abs(_e4268.x)))));
let _e4275=crease_1;
let _e4280=crease_1;
fold=(sin((_e4275*183f))+(0.63f*sin(((_e4280*339f)+0.82f))));
let _e4292=crease_1;
let _e4293=fwidth(_e4292);
filtered=(1f-smoothstep(0.003f,0.011f,_e4293));
let _e4297=c_8;
let _e4300=weave;
let _e4302=fibre;
let _e4307=fold;
let _e4309=tension;
let _e4313=actors[actorSlot()].flutter;
let _e4318=filtered;
c_8=(_e4297*((0.987f+((0.039f*_e4300)*cos(_e4302)))+((((0.094f*_e4307)*_e4309)*(1f-(0.32f*_e4313.z)))*_e4318)));
let _e4322=c_8;
let _e4323=global.fill;
let _e4326=fresnel_2;
let _e4332=weave;
let _e4334=fibre;
c_8=(_e4322+(((_e4323*0.036f)*pow(_e4326,0.62f))*(0.68f+((0.32f*_e4332)*cos(_e4334)))));
let _e4340=c_8;
let _e4342=global.weather;
c_8=(_e4340*(1f-(_e4342.x*0.092f)));
}
}
}
}
let _e4348=c_8;
let _e4349=cavity();
c_8=(_e4348*_e4349);
}
}
}
}
}
}
}
}
}
}
}
}
}
let _e4351=kind_1;
let _e4354=kind_1;
let _e4358=uv_1;
let _e4363=point_1;
if((((_e4351==3i)||(_e4354==4i))&&(_e4358.x<0f))&&(_e4363.y>150f)){
{
let _e4368=point_1;
let _e4370=global.vent;
offset=(_e4368.xz-_e4370.xz);
let _e4374=offset;
r_7=length(_e4374);
let _e4377=r_7;
if(_e4377<900f){
{
let _e4380=r_7;
phase_1=((_e4380-280f)*0.012f);
let _e4388=phase_1;
let _e4393=phase_1;
bend=((0.16f+(0.043f*sin(_e4388)))+(0.024f*sin((_e4393*2.7f))));
let _e4400=offset;
let _e4402=offset;
let _e4407=bend;
angle=(atan2(_e4400.y,(_e4402.x+0.00001f))-_e4407);
let _e4410=angle;
let _e4420=r_7;
across_4=(((fract(((_e4410*1.2732395f)+0.5f))-0.5f)*0.7853982f)*_e4420);
let _e4424=offset;
let _e4426=noise2_((0.004f*_e4424));
rock_1=_e4426;
let _e4428=across_4;
let _e4430=rock_1;
channel=abs((_e4428+(16f*(_e4430-0.5f))));
let _e4439=rock_1;
let _e4445=r_7;
width_3=((9f+(17f*_e4439))*(1f-smoothstep(300f,825f,_e4445)));
let _e4451=width_3;
let _e4454=width_3;
let _e4457=channel;
hot=(1f-smoothstep((_e4451*0.46f),(_e4454+1f),_e4457));
let _e4461=channel;
let _e4465=phase_1;
let _e4468=rock_1;
split=abs(((_e4461-24f)-(14f*sin(((_e4465*1.73f)+_e4468)))));
let _e4475=hot;
let _e4479=split;
let _e4484=rock_1;
hot=max(_e4475,((1f-smoothstep(0f,5f,_e4479))*smoothstep(0.32f,0.61f,_e4484)));
let _e4489=width_3;
let _e4490=width_3;
let _e4495=channel;
margin=(1f-smoothstep(_e4489,((_e4490*2.7f)+12f),_e4495));
let _e4502=r_7;
let _e4504=rock_1;
rim_2=(1f-smoothstep(257f,368f,(_e4502+(32f*_e4504))));
let _e4510=r_7;
let _e4513=global.time;
let _e4517=across_4;
let _e4520=rock_1;
let _e4525=noise2_(vec2f(((_e4510*0.005f)-(_e4513*0.014f)),((_e4517*0.012f)+(_e4520*0.06f))));
vein=_e4525;
let _e4529=vein;
let _e4532=rock_1;
core=smoothstep(0.29f,0.68f,((_e4529*0.79f)+(_e4532*0.21f)));
let _e4538=rim_2;
let _e4539=hot;
let _e4544=r_7;
heat_1=(max(_e4538,_e4539)*(1f-smoothstep(700f,842f,_e4544)));
let _e4549=c_8;
let _e4558=point_1;
c_8=(_e4549*mix(vec3(1f),vec3f(0.77f,0.54f,0.47f),vec3(smoothstep(190f,595f,_e4558.y))));
let _e4564=c_8;
let _e4569=margin;
let _e4571=rim_2;
let _e4578=r_7;
c_8=(_e4564+((vec3f(0.45f,0.076f,0.009f)*(_e4569+(0.55f*_e4571)))*(1f-smoothstep(480f,864f,_e4578))));
let _e4583=c_8;
let _e4592=core;
let _e4595=heat_1;
let _e4598=core;
c_8=mix(_e4583,(vec3f(1.35f,0.12f,0.01f)+(vec3f(0.8f,0.64f,0.095f)*_e4592)),vec3((_e4595*(0.48f+(0.52f*_e4598)))));
}
}
}
}
let _e4604=global.lavaLight;
let _e4608=kind_1;
let _e4612=d_10;
if(((_e4604.x>0f)&&(_e4608!=68i))&&(_e4612<138f)){
{
let _e4619=d_10;
spread_2=(1f-smoothstep(18f,138f,_e4619));
let _e4623=point_1;
let _e4625=global.headlamp;
delta_1=(_e4623.xz-_e4625.xy);
let _e4629=delta_1;
let _e4630=global.headlamp;
let _e4633=global.headlamp;
let _e4637=global.lavaLight;
side_1=(dot(_e4629,vec2f(-(_e4630.w),_e4633.z))*_e4637.y);
let _e4644=side_1;
let _e4648=side_1;
let _e4651=global.tube;
facing_10=mix(smoothstep(-4f,6f,_e4644),smoothstep(0f,7f,abs(_e4648)),_e4651);
let _e4654=global.lavaLight;
let _e4656=spread_2;
let _e4660=facing_10;
warm=((_e4654.x*_e4656)*(0.34f+(0.66f*_e4660)));
let _e4665=c_8;
let _e4670=warm;
let _e4675=global.time;
let _e4677=point_1;
c_8=(_e4665+((vec3f(0.25f,0.061f,0.009f)*_e4670)*(0.76f+(0.24f*sin(((0.73f*_e4675)+_e4677.y))))));
let _e4685=d_10;
let _e4688=facing_10;
if((_e4685>5f)&&(_e4688>0.36f)){
{
let _e4692=point_1;
let _e4699=global.time;
let _e4703=noise2_(((_e4692.xz*0.014f)+vec2f(0f,(-0.013f*_e4699))));
veil_1=_e4703;
let _e4705=c_8;
let _e4710=warm;
let _e4714=veil_1;
let _e4719=d_10;
c_8=(_e4705+(((vec3f(0.183f,0.1f,0.053f)*_e4710)*smoothstep(0.35f,0.72f,_e4714))*smoothstep(5f,35f,_e4719)));
}
}
}
}
let _e4723=global.tube;
let _e4726=kind_1;
let _e4730=kind_1;
if(((_e4723>0f)&&(_e4726!=67i))&&(_e4730!=68i)){
{
let _e4734=global.tube;
let _e4738=d_10;
lit_8=(_e4734*(1f-smoothstep(54f,225f,_e4738)));
let _e4743=c_8;
let _e4744=c_8;
let _e4755=lit_8;
c_8=mix(_e4743,((_e4744*vec3f(0.93f,0.72f,0.68f))+vec3f(0.047f,0.019f,0.011f)),vec3(_e4755));
}
}
let _e4761=point_1;
let _e4771=global.twilight;
let _e4775=global.weather;
air_1=(((0.000118f+(0.000226f*exp((-(max(0f,_e4761.y))/462f))))+(0.000075f*_e4771))+(0.0026f*_e4775.y));
let _e4782=point_1;
let _e4784=global.eye;
valleyMist=clamp((0.65f-(0.0011f*(_e4782.y-_e4784.y))),0f,1f);
let _e4794=d_10;
let _e4796=air_1;
let _e4798=global.front;
let _e4800=valleyMist;
fog=(1f-exp((-(_e4794)*(_e4796+((0.00023f*_e4798)*_e4800)))));
let _e4807=global.stormBank;
let _e4811=d_10;
if((_e4807.w>0.01f)&&(_e4811>180f)){
{
let _e4815=point_1;
let _e4817=global.eye;
let _e4820=global.stormBank;
let _e4823=global.stormBank;
into=(dot((_e4815.xz-_e4817.xz),_e4820.xy)-_e4823.z);
let _e4830=into;
let _e4832=global.stormBank;
veil_2=(smoothstep(-170f,720f,_e4830)*_e4832.w);
let _e4836=fog;
let _e4837=veil_2;
let _e4839=fog;
fog=(_e4836+((_e4837*(1f-_e4839))*0.75f));
let _e4845=haze_11;
let _e4846=haze_11;
let _e4852=veil_2;
haze_11=mix(_e4845,(_e4846*vec3f(0.61f,0.68f,0.77f)),vec3(_e4852));
}
}
let _e4855=fog;
let _e4859=d_10;
let _e4863=global.tube;
fog=mix(_e4855,(1f-exp((-0.007f*_e4859))),_e4863);
let _e4865=haze_11;
let _e4870=global.tube;
haze_11=mix(_e4865,vec3f(0.094f,0.057f,0.062f),vec3(_e4870));
let _e4873=c_8;
let _e4874=haze_11;
let _e4875=fog;
c_8=mix(_e4873,_e4874,vec3(clamp(_e4875,0f,0.946f)));
let _e4881=global.eye;
let _e4885=point_1;
let _e4890=d_10;
let _e4894=global.detailLevel;
if((((_e4881.y>1190f)&&(_e4885.y<1250f))&&(_e4890>210f))&&(_e4894>0.5f)){
{
let _e4898=global.eye;
let _e4903=global.eye;
let _e4905=point_1;
h_7=clamp(((_e4898.y-1110f)/max(1f,(_e4903.y-_e4905.y))),0f,1f);
let _e4914=global.eye;
let _e4916=point_1;
let _e4918=h_7;
let _e4923=global.time;
q_12=((mix(_e4914.xz,_e4916.xz,vec2(_e4918))*0.00036f)+(_e4923*vec2f(0.00019f,0.0001f)));
let _e4930=q_12;
let _e4931=noise2_(_e4930);
let _e4935=q_12;
let _e4938=noise2_((_e4935*3.1f));
let _e4942=q_12;
let _e4945=noise2_((_e4942*9.2f));
top=(((_e4931*0.65f)+(0.23f*_e4938))+(0.12f*_e4945));
let _e4951=top;
let _e4953=global.front;
let _e4959=global.eye;
density_3=(smoothstep(0.28f,0.62f,(_e4951+(0.17f*_e4953)))*smoothstep(1190f,1510f,_e4959.y));
let _e4964=haze_11;
let _e4965=global.fill;
let _e4968=global.glow;
let _e4972=top;
cap_1=mix(_e4964,((_e4965*0.88f)+(_e4968*0.44f)),vec3(_e4972));
let _e4976=c_8;
let _e4977=cap_1;
let _e4978=density_3;
let _e4982=point_1;
let _e4989=d_10;
c_8=mix(_e4976,_e4977,vec3(((_e4978*(1f-smoothstep(890f,1250f,_e4982.y)))*smoothstep(210f,510f,_e4989))));
}
}
let _e4994=c_8;
let _e4995=global.glow;
let _e4997=sun_6;
let _e5002=sun_6;
let _e5010=d_10;
c_8=(_e4994+((_e4995*((0.093f*pow(_e4997,15f))+(0.308f*pow(_e5002,180f))))*smoothstep(2f,140f,_e5010)));
let _e5014=c_8;
let _e5015=v_17;
let _e5016=d_10;
let _e5017=sun_6;
let _e5018=shafts(_e5015,_e5016,_e5017);
c_8=(_e5014+_e5018);
let _e5020=marine;
if(_e5020>0f){
let _e5023=c_8;
let _e5024=v_17;
let _e5025=sun_6;
let _e5026=haze_11;
let _e5027=skyColour(_e5024,_e5025,_e5026);
let _e5028=marine;
c_8=mix(_e5023,_e5027,vec3(_e5028));
}
let _e5031=c_8;
let _e5032=v_17;
let _e5033=d_10;
let _e5034=plume(_e5031,_e5032,_e5033);
let _e5035=film(_e5034);
let _e5036=actorFade();
pixel=vec4f(_e5035.x,_e5035.y,_e5035.z,_e5036);
return;
}
@fragment fn main(@location(0)point:vec3f,@location(1)N:vec3f,@location(2)tint:vec3f,@location(3)localPos:vec3f,@location(4)uv:vec2f,@location(5)@interpolate(flat)kind:i32,@location(6)@interpolate(flat)actorVarying:u32)->FragmentOutput{
point_1=point;
N_1=N;
tint_1=tint;
localPos_1=localPos;
uv_1=uv;
kind_1=kind;
actorVarying_1=actorVarying;
main_1();
let _e203=pixel;
return FragmentOutput(_e203);
}
`,software:`diagnostic(off,derivative_uniformity);
struct Scene{
tyrePlane:array<vec4f,66>,guidePanel:vec2f,guideAngles:vec4f,eye:vec3f,forward:vec3f,right:vec3f,up:vec3f,light:vec3f,downwind:vec2f,weather:vec4f,time:f32,transport:f32,season:f32,spraySpeed:f32,breath:vec3f,castShadow:i32,lens:vec2f,windTravel:vec2f,ranges:vec4f,sky:vec3f,horizon:vec3f,fill:vec3f,beam:vec3f,glow:vec3f,anchor:vec3f,sunView:mat3x3f,shadows:i32,twilight:f32,front:f32,detailLevel:f32,shelter:f32,seaAir:f32,snowRise:f32,roadFilm:vec3f,boreAxis:vec3f,vent:vec3f,tube:f32,lavaLight:vec2f,bore:vec4f,cloudTravel:vec2f,stormBank:vec4f,headlamp:vec4f,hdr:i32,}
struct Actor{
bones:array<mat4x4f,15>,chain:array<vec4f,8>,cogs:array<vec4f,3>,basis:mat3x3f,cockpit:vec4f,bikeSet:vec4f,trim:vec4f,origin:vec3f,opacity:f32,roadNormal:vec3f,shade:f32,fit:vec3f,kitIndex:f32,drive:vec3f,shifting:f32,accessory:vec3f,bib:i32,flutter:vec3f,hairColor:vec3f,shades:vec3f,jersey:vec3f,complexion:vec3f,helmet:vec3f,shoe:vec3f,paint:vec3f,brakes:vec2f,groom:vec2f,equipment:vec2f,finish:vec2f,freehub:vec2f,spin:vec2f,steer:vec2f,chassis:vec2f,}
;
struct Draw{
actor:i32,opacity:f32,record:u32,instanced:u32,}
@group(2)@binding(0)var<uniform>draw:Draw;
@group(3)@binding(0)var<storage,read>actors:array<Actor>;
fn actorData(i:u32)->Actor{
return actors[i];
}
fn actorSlot()->u32{
return select(draw.record,actorVarying_1,draw.instanced!=0u);
}
fn actorFade()->f32{
if(draw.instanced==1u){
return actors[actorSlot()].opacity;
}
if(draw.instanced==2u){
return actors[actorSlot()].shade;
}
return draw.opacity;
}
struct FragmentOutput{
@location(0)pixel:vec4f,}
const span:f32=24576f;
const thickness:f32=740f;
@group(1)@binding(0)var<uniform>global:Scene;
@group(0)@binding(0)var grain_t:texture_2d<f32>;
@group(0)@binding(1)var grain_s:sampler;
@group(0)@binding(2)var forest_t:texture_2d<f32>;
@group(0)@binding(3)var forest_s:sampler;
@group(0)@binding(4)var ridge_t:texture_2d<f32>;
@group(0)@binding(5)var ridge_s:sampler;
@group(0)@binding(6)var occlusion_t:texture_depth_2d;
@group(0)@binding(7)var occlusion_s:sampler_comparison;
var<private>point_1:vec3f;
var<private>N_1:vec3f;
var<private>tint_1:vec3f;
var<private>localPos_1:vec3f;
var<private>uv_1:vec2f;
var<private>kind_1:i32;
var<private>pixel:vec4f;
var<private>actorVarying_1:u32;
fn gust(pos:vec2f)->f32{
var pos_1:vec2f;
var q:vec2f;
pos_1=pos;
let _e169=pos_1;
let _e170=global.windTravel;
q=((_e169-_e170)/vec2(64f));
let _e177=q;
let _e185=q;
return((0.61f*sin(dot(_e177,vec2f(17f,8f))))+(0.39f*sin(dot(_e185,vec2f(-9f,29f)))));
}
fn noise2_(p:vec2f)->f32{
var p_1:vec2f;
p_1=p;
let _e169=p_1;
let _e170=textureSample(grain_t,grain_s,_e169);
return _e170.x;
}
fn sq(x:f32)->f32{
var x_1:f32;
x_1=x;
let _e169=x_1;
let _e170=x_1;
return(_e169*_e170);
}
fn numberInk(p_2:vec2f)->f32{
var p_3:vec2f;
var mask:array<i32,10> =array<i32,10>(63i,6i,91i,79i,102i,109i,125i,7i,127i,111i);
var local:i32;
var local_1:i32;
var count:i32;
var x_2:f32;
var cell:i32;
var local_2:i32;
var local_3:i32;
var factor:i32;
var bits:i32;
var q_1:vec2f;
var y:f32;
var local_4:i32;
var local_5:i32;
var local_6:i32;
var vertical:i32;
var local_7:i32;
var local_8:i32;
var horizontal:i32;
var d:f32=2f;
var local_9:f32;
var aa:f32;
var local_10:f32;
p_3=p_2;
let _e181=actors[actorSlot()].bib;
if(_e181>=100i){
local_1=3i;
}
else{
let _e185=actors[actorSlot()].bib;
if(_e185>=10i){
local=2i;
}
else{
local=1i;
}
let _e191=local;
local_1=_e191;
}
let _e193=local_1;
count=_e193;
let _e195=p_3;
let _e202=count;
x_2=(((_e195.x-0.5f)*3.45f)+(0.5f*f32(_e202)));
let _e207=x_2;
cell=i32(floor(_e207));
let _e211=cell;
let _e212=count;
if(_e211==(_e212-3i)){
local_3=100i;
}
else{
let _e217=cell;
let _e218=count;
if(_e217==(_e218-2i)){
local_2=10i;
}
else{
local_2=1i;
}
let _e225=local_2;
local_3=_e225;
}
let _e227=local_3;
factor=_e227;
let _e229=actors[actorSlot()].bib;
let _e230=factor;
let _e235=mask[((_e229/_e230)%10i)];
bits=_e235;
let _e237=x_2;
let _e241=p_3;
q_1=vec2f((fract(_e237)-0.5f),((_e241.y-0.5f)*2.08f));
let _e249=q_1;
y=abs(_e249.y);
let _e253=q_1;
if(_e253.x>0f){
let _e257=q_1;
if(_e257.y>0f){
local_4=2i;
}
else{
local_4=4i;
}
let _e264=local_4;
local_6=_e264;
}
else{
let _e265=q_1;
if(_e265.y>0f){
local_5=32i;
}
else{
local_5=16i;
}
let _e272=local_5;
local_6=_e272;
}
let _e274=local_6;
vertical=_e274;
let _e276=y;
if(_e276<0.3f){
local_8=64i;
}
else{
let _e280=q_1;
if(_e280.y>0f){
local_7=1i;
}
else{
local_7=8i;
}
let _e287=local_7;
local_8=_e287;
}
let _e289=local_8;
horizontal=_e289;
let _e293=bits;
let _e294=vertical;
if((_e293&_e294)!=0i){
let _e298=d;
let _e299=q_1;
let _e305=y;
d=min(_e298,max(abs((abs(_e299.x)-0.31f)),(abs((_e305-0.3f))-0.31f)));
}
let _e313=bits;
let _e314=horizontal;
if((_e313&_e314)!=0i){
let _e318=d;
let _e319=y;
let _e320=horizontal;
if(_e320==64i){
local_9=0f;
}
else{
local_9=0.6f;
}
let _e326=local_9;
let _e329=q_1;
d=min(_e318,max(abs((_e319-_e326)),(abs(_e329.x)-0.34f)));
}
let _e336=p_3;
let _e337=fwidth(_e336);
aa=clamp((length(_e337)*0.78f),0.007f,0.08f);
let _e345=cell;
let _e348=cell;
let _e349=count;
if((_e345>=0i)&&(_e348<_e349)){
let _e354=aa;
let _e357=aa;
let _e359=d;
local_10=(1f-smoothstep((0.083f-_e354),(0.094f+_e357),_e359));
}
else{
local_10=0f;
}
let _e364=local_10;
return _e364;
}
fn film(c:vec3f)->vec3f{
var c_1:vec3f;
var hi:vec3f;
c_1=c;
let _e169=global.hdr;
if(_e169!=0i){
{
let _e172=c_1;
return max(_e172,vec3(0f));
}
}
let _e176=c_1;
hi=max((_e176-vec3(0.79f)),vec3(0f));
let _e184=c_1;
let _e188=hi;
let _e190=hi;
return(min(_e184,vec3(0.79f))+(_e188/(vec3(1f)+(_e190*4.2f))));
}
fn visibility(d_1:f32,facing:f32)->f32{
var d_2:f32;
var facing_1:f32;
var reach:f32;
var q_2:vec3f;
var lit:f32;
d_2=d_1;
facing_1=facing;
let _e173=global.ranges;
reach=mix(43f,19f,_e173.z);
let _e177=global.shadows;
let _e180=d_2;
let _e181=reach;
if((_e177==0i)||(_e180>_e181)){
return 1f;
}
let _e187=global.sunView;
let _e188=point_1;
let _e189=global.anchor;
q_2=(vec3(0.5f)+(0.5f*(_e187*(_e188-_e189))));
let _e197=q_2;
let _e202=facing_1;
q_2.z=(_e197.z-((0.068f+(0.196f*(1f-_e202)))/360f));
let _e209=q_2;
let _e212=textureSampleCompare(occlusion_t,occlusion_s,_e209.xy,_e209.z);
lit=_e212;
let _e214=lit;
let _e216=reach;
let _e219=reach;
let _e220=d_2;
return mix(_e214,1f,smoothstep((_e216*0.67f),_e219,_e220));
}
fn cloudBase()->f32{
let _e170=global.eye;
return max(3720f,(_e170.y+450f));
}
fn cloudUV(p_4:vec3f,ray:vec3f)->vec2f{
var p_5:vec3f;
var ray_1:vec3f;
var rise:f32;
p_5=p_4;
ray_1=ray;
let _e174=cloudBase();
let _e179=p_5;
rise=max(0f,((_e174+370f)-_e179.y));
let _e184=p_5;
let _e186=ray_1;
let _e188=rise;
let _e190=ray_1;
let _e199=global.cloudTravel;
return(((_e184.xz+(_e186.xz*(_e188/max(0.045f,_e190.y))))/vec2(24576f))-_e199);
}
fn cloudCover(q_3:vec2f)->f32{
var q_4:vec2f;
var bank:f32;
q_4=q_3;
let _e171=q_4;
let _e172=noise2_(_e171);
bank=_e172;
let _e174=bank;
let _e176=global.weather;
let _e181=global.front;
return((_e174+(0.115f*_e176.x))+(0.054f*_e181));
}
fn plume(c_2:vec3f,v:vec3f,depth:f32)->vec3f{
var c_3:vec3f;
var v_1:vec3f;
var depth_1:f32;
var centre:vec3f;
var t:f32;
var q_5:vec3f;
var h:f32;
var drift:vec2f;
var radius:f32;
var crosswind:f32;
var p_6:vec2f;
var curl:f32;
var haze:f32;
var r:f32;
var density:f32;
var steam:vec3f;
var fountain:f32;
var flare:f32;
c_3=c_2;
v_1=v;
depth_1=depth;
let _e175=global.bore;
let _e179=global.tube;
let _e183=depth_1;
if(((_e175.w==0f)||(_e179>0f))||(_e183<230f)){
let _e187=c_3;
return _e187;
}
let _e188=global.vent;
let _e189=global.eye;
centre=(_e188-_e189);
let _e192=centre;
let _e194=v_1;
let _e198=v_1;
let _e200=v_1;
t=(dot(_e192.xz,_e194.xz)/max(0.01f,dot(_e198.xz,_e200.xz)));
let _e206=t;
let _e209=t;
let _e210=depth_1;
let _e213=t;
if(((_e206<=0f)||(_e209>=_e210))||(_e213>9800f)){
let _e217=c_3;
return _e217;
}
let _e218=t;
let _e219=v_1;
let _e221=centre;
q_5=((_e218*_e219)-_e221);
let _e224=q_5;
let _e229=q_5;
let _e234=q_5;
let _e236=q_5;
if(((_e224.y< -115f)||(_e229.y>625f))||(dot(_e234.xz,_e236.xz)>291600f)){
let _e244=c_3;
return _e244;
}
let _e245=q_5;
h=clamp((_e245.y/625f),0f,1f);
let _e256=h;
drift=(vec2f(176f,38f)*_e256);
let _e261=h;
radius=(58f+(206f*_e261));
let _e265=q_5;
let _e267=drift;
let _e269=v_1;
let _e272=v_1;
crosswind=dot((_e265.xz-_e267),vec2f(-(_e269.z),_e272.x));
let _e277=crosswind;
let _e278=q_5;
let _e281=global.time;
p_6=(vec2f(_e277,(_e278.y-(4f*_e281)))*0.00105f);
let _e289=p_6;
let _e292=global.time;
let _e296=noise2_(((0.56f*_e289)+vec2((0.002f*_e292))));
curl=_e296;
let _e299=curl;
let _e302=p_6;
let _e306=curl;
let _e310=noise2_(((_e302*1.79f)+vec2((0.04f*_e306))));
let _e314=p_6;
let _e317=noise2_((_e314*3.4f));
haze=(((0.54f*_e299)+(0.31f*_e310))+(0.15f*_e317));
let _e321=crosswind;
let _e322=radius;
let _e325=curl;
let _e331=radius;
r=(abs((_e321+((_e322*1.51f)*(_e325-0.5f))))/_e331);
let _e337=r;
let _e341=haze;
let _e350=q_5;
let _e357=h;
let _e364=t;
let _e370=haze;
density=(((((1f-smoothstep(0.12f,1.44f,((_e337+0.48f)-(1.23f*_e341))))*smoothstep(-115f,-24f,_e350.y))*(1f-smoothstep(0.25f,1f,_e357)))*(1f-smoothstep(4200f,9800f,_e364)))*smoothstep(0.09f,0.62f,_e370));
let _e374=global.fill;
let _e376=global.beam;
let _e381=haze;
steam=((_e374+(0.44f*_e376))*(0.14f+(0.77f*_e381)));
let _e391=haze;
let _e394=q_5;
fountain=(1f-smoothstep(-25f,(185f+(52f*_e391)),_e394.y));
let _e399=fountain;
let _e403=r;
flare=(_e399*(1f-smoothstep(0.25f,1.7f,_e403)));
let _e408=steam;
let _e413=flare;
let _e418=global.time;
let _e421=haze;
steam=(_e408+((vec3f(1.62f,0.36f,0.055f)*_e413)*(0.78f+(0.22f*sin(((0.94f*_e418)+(4f*_e421)))))));
let _e429=c_3;
let _e430=steam;
let _e431=density;
let _e438=flare;
let _e442=t;
return(mix(_e429,_e430,vec3(_e431))+((vec3f(0.31f,0.072f,0.012f)*_e438)*max(0f,(1f-(_e442/8100f)))));
}
fn skyColour(v_2:vec3f,sun:f32,haze_1:vec3f)->vec3f{
var v_3:vec3f;
var sun_1:f32;
var haze_2:vec3f;
var h_1:f32;
var c_4:vec3f;
var facing_2:f32;
var wall:f32;
var fade:f32;
var night:f32;
var low:vec3f;
var high:vec3f;
var k:vec2f;
var mask_1:f32=0f;
var clouds:f32;
var rim:f32;
var moon:f32;
var squall:vec3f;
var axis:vec2f;
var intersection:vec2f;
var col:f32;
var streak:f32;
var drift_1:f32;
var veil:f32;
var star:vec2f;
var spark:f32;
v_3=v_2;
sun_1=sun;
haze_2=haze_1;
let _e176=v_3;
h_1=max(0f,_e176.y);
let _e180=haze_2;
let _e181=global.sky;
let _e185=h_1;
c_4=mix(_e180,_e181,vec3((1f-exp((-4.6f*_e185)))));
let _e192=c_4;
let _e197=h_1;
c_4=(_e192*(1f-(0.43f*smoothstep(0.32f,1f,_e197))));
let _e202=v_3;
let _e204=global.stormBank;
facing_2=dot(_e202.xz,_e204.xy);
let _e208=global.front;
let _e212=facing_2;
let _e218=h_1;
wall=((_e208*smoothstep(-0.33f,0.82f,_e212))*(1f-smoothstep(0.11f,0.56f,_e218)));
let _e225=h_1;
fade=smoothstep(0.038f,0.19f,_e225);
let _e231=global.sky;
let _e233=global.sky;
night=(1f-smoothstep(0.03f,0.19f,(_e231.x+_e233.y)));
let _e243=global.sky;
let _e249=global.twilight;
low=mix(vec3f(0.54f,0.6f,0.69f),((_e243*0.79f)+vec3(0.055f)),vec3(_e249));
let _e257=global.glow;
let _e260=night;
let _e264=global.twilight;
high=mix(vec3f(1.04f,1.025f,1.01f),(_e257*(0.96f-(0.69f*_e260))),vec3(_e264));
let _e268=global.eye;
let _e269=v_3;
let _e270=cloudUV(_e268,_e269);
k=_e270;
{
let _e274=k;
let _e275=cloudCover(_e274);
let _e277=wall;
clouds=(_e275+(0.15f*_e277));
let _e282=clouds;
let _e285=k;
let _e288=noise2_((_e285*3f));
clouds=((0.72f*_e282)+(0.28f*_e288));
let _e293=clouds;
let _e294=k;
let _e295=global.light;
let _e300=noise2_((_e294+(_e295.xz*0.011f)));
rim=smoothstep(0.028f,0.137f,(_e293-_e300));
let _e305=fade;
let _e309=clouds;
mask_1=((0.96f*_e305)*smoothstep(0.46f,0.615f,_e309));
let _e312=c_4;
let _e313=low;
let _e314=high;
let _e316=clouds;
let _e322=rim;
let _e329=mask_1;
c_4=mix(_e312,mix(_e313,_e314,vec3(clamp(((0.46f+((_e316-0.6f)*2.4f))+_e322),0f,1f))),vec3(_e329));
}
let _e332=c_4;
let _e333=global.glow;
let _e335=sun_1;
let _e340=sun_1;
let _e348=sun_1;
let _e355=mask_1;
c_4=(_e332+((_e333*(((0.24f*pow(_e335,16f))+(0.56f*pow(_e340,240f)))+(2.4f*smoothstep(0.99965f,0.99992f,_e348))))*(1f-(0.77f*_e355))));
let _e361=v_3;
moon=max(0f,dot(_e361,vec3f(0.36097598f,0.270732f,-0.8924128f)));
let _e375=c_4;
let _e381=mask_1;
let _e384=night;
let _e387=moon;
let _e394=moon;
c_4=(_e375+(((vec3f(0.71f,0.84f,1f)*(1f-_e381))*_e384)*((0.32f*pow(_e387,190f))+(1.83f*smoothstep(0.99956f,0.99966f,_e394)))));
let _e404=haze_2;
let _e407=global.twilight;
squall=mix(vec3f(0.18f,0.239f,0.324f),(_e404*0.43f),vec3(_e407));
let _e411=c_4;
let _e412=squall;
let _e413=wall;
let _e416=mask_1;
c_4=mix(_e411,_e412,vec3((_e413*(0.31f+(0.44f*_e416)))));
let _e422=global.stormBank;
let _e426=facing_2;
let _e430=h_1;
if(((_e422.w>0.01f)&&(_e426>0.05f))&&(_e430<0.41f)){
{
let _e434=global.stormBank;
let _e437=global.stormBank;
axis=vec2f(-(_e434.y),_e437.x);
let _e441=global.eye;
let _e443=v_3;
let _e445=global.stormBank;
let _e447=facing_2;
intersection=(_e441.xz+(_e443.xz*(_e445.z/_e447)));
let _e452=intersection;
let _e453=axis;
let _e457=h_1;
col=((dot(_e452,_e453)*0.0021f)+(_e457*0.32f));
let _e462=col;
let _e465=h_1;
let _e468=global.time;
let _e473=noise2_(vec2f((_e462*9f),((_e465*1.7f)+(_e468*0.017f))));
streak=_e473;
let _e476=col;
let _e477=global.time;
let _e481=noise2_(vec2f(_e476,(_e477*0.009f)));
let _e484=streak;
drift_1=((0.62f*_e481)+(0.38f*_e484));
let _e492=drift_1;
let _e495=h_1;
let _e500=facing_2;
veil=((1f-smoothstep(0.07f,(0.26f+(0.12f*_e492)),_e495))*smoothstep(0.05f,0.82f,_e500));
let _e504=c_4;
let _e505=haze_2;
let _e506=squall;
let _e510=global.stormBank;
let _e512=veil;
let _e516=drift_1;
c_4=mix(_e504,mix(_e505,_e506,vec3(0.53f)),vec3(((_e510.w*_e512)*(0.15f+(0.58f*_e516)))));
}
}
let _e522=v_3;
let _e526=v_3;
star=((_e522.xy*480f)+vec2((_e526.z*162f)));
let _e533=star;
let _e543=textureSampleBias(grain_t,grain_s,((floor(_e533)+vec2(0.5f))/vec2(512f)),-5f);
spark=_e543.y;
let _e546=c_4;
let _e547=night;
let _e549=mask_1;
let _e554=spark;
let _e559=star;
c_4=(_e546+vec3((((_e547*(1f-_e549))*smoothstep(0.996f,1f,_e554))*(0.85f-(0.82f*length((fract(_e559)-vec2(0.5f))))))));
let _e570=c_4;
let _e576=global.fill;
let _e580=global.weather;
return mix(_e570,(vec3f(0.56f,0.655f,0.717f)*(vec3(0.42f)+_e576)),vec3((_e580.x*0.65f)));
}
fn environment(r_1:vec3f,roughness:f32,haze_3:vec3f)->vec3f{
var r_2:vec3f;
var roughness_1:f32;
var haze_4:vec3f;
var blur:f32;
var ground:vec3f;
var above:vec3f;
var strip:f32;
var key:f32;
var rim_1:f32;
var ridgeY:f32=0.065f;
var reflection:vec3f;
r_2=r_1;
roughness_1=roughness;
haze_4=haze_3;
let _e177=roughness_1;
blur=(0.015f+(0.39f*_e177));
let _e181=global.fill;
ground=(_e181*vec3f(0.34f,0.36f,0.29f));
let _e188=haze_4;
let _e189=global.sky;
let _e192=r_2;
above=mix(_e188,_e189,vec3(smoothstep(0f,0.67f,_e192.y)));
let _e199=textureDimensions(grain_t,0i);
if(vec2i(_e199).x==1i){
{
let _e204=r_2;
strip=abs(dot(_e204,vec3f(0.89f,0.41f,-0.19f)));
let _e216=blur;
let _e218=strip;
key=(1f-smoothstep(0.055f,(0.075f+_e216),_e218));
let _e223=blur;
let _e226=r_2;
rim_1=smoothstep((0.89f-_e223),1f,_e226.y);
let _e230=ground;
let _e233=above;
let _e237=r_2;
let _e245=roughness_1;
let _e248=key;
let _e251=rim_1;
return(mix((_e230*0.55f),_e233,vec3((0.28f+(0.62f*max(0f,_e237.y)))))+((1f-_e245)*vec3(((1.28f*_e248)+(1.09f*_e251)))));
}
}
let _e259=ground;
let _e260=above;
let _e261=ridgeY;
let _e262=blur;
let _e264=ridgeY;
let _e265=blur;
let _e267=r_2;
reflection=mix(_e259,_e260,vec3(smoothstep((_e261-_e262),(_e264+_e265),_e267.y)));
let _e273=reflection;
let _e274=global.fill;
let _e277=global.shelter;
return mix(_e273,(_e274*0.13f),vec3(_e277));
}
fn lake(v_4:vec3f,d_3:f32,haze_5:vec3f)->vec3f{
var v_5:vec3f;
var d_4:f32;
var haze_6:vec3f;
var q_6:vec2f;
var s:vec2f=vec2(0f);
var calm:f32;
var chop:f32;
var n:vec3f;
var r_3:vec3f;
var band:vec2f;
var line:f32;
var mount:f32;
var above_1:vec3f;
var reflection_1:vec3f;
var nv:f32;
var f:f32;
var deep:vec3f=vec3f(0.012f,0.07f,0.11f);
var shallow:vec3f=vec3f(0.04f,0.2f,0.19f);
var body:vec3f;
var crest:f32;
var c_5:vec3f;
var h_2:vec3f;
var nh:f32;
var rough:f32;
var a2_:f32;
var lobe:f32;
var local_11:f32;
var lit_1:f32;
var glint:vec3f;
v_5=v_4;
d_4=d_3;
haze_6=haze_5;
let _e175=point_1;
q_6=_e175.xz;
let _e181=s;
let _e182=q_6;
let _e187=global.time;
let _e193=textureSample(grain_t,grain_s,((_e182*vec2f(0.011f,0.016f))+(_e187*vec2f(0.004f,0.006f))));
s=(_e181+((_e193.zw-vec2(0.5f))*1f));
let _e201=s;
let _e210=q_6;
let _e214=global.time;
let _e220=textureSample(grain_t,grain_s,(((mat2x2f(vec2f(0.8f,0.6f),vec2f(-0.6f,0.8f))*_e210)*0.031f)-(_e214*vec2f(0.011f,0.004f))));
s=(_e201+((_e220.zw-vec2(0.5f))*0.62f));
let _e231=d_4;
calm=(1f-smoothstep(40f,900f,_e231));
let _e235=global.ranges;
if(_e235.w<1f){
{
let _e239=s;
let _e248=q_6;
let _e252=global.time;
let _e259=textureSample(grain_t,grain_s,(((mat2x2f(vec2f(0.3f,-0.95f),vec2f(0.95f,0.3f))*_e248)*0.083f)+(_e252*vec2f(0.019f,-0.012f))));
let _e266=calm;
s=(_e239+(((_e259.zw-vec2(0.5f))*0.42f)*_e266));
}
}
let _e271=calm;
let _e275=global.weather;
chop=(mix(0.16f,0.62f,_e271)*(1f+(0.8f*_e275.w)));
let _e281=s;
let _e283=chop;
let _e286=s;
let _e288=chop;
n=normalize(vec3f((_e281.x*_e283),1f,(_e286.y*_e288)));
let _e293=v_5;
let _e294=n;
r_3=reflect(_e293,_e294);
let _e298=r_3;
r_3.y=abs(_e298.y);
let _e301=r_3;
let _e303=r_3;
let _e310=textureSample(ridge_t,ridge_s,vec2f((atan2(_e301.x,_e303.z)/6.2831855f),0.5f));
band=_e310.xy;
let _e313=band;
line=(_e313.x*1.3f);
let _e321=line;
let _e322=r_3;
mount=smoothstep(-0.03f,0.03f,(_e321-_e322.y));
let _e327=haze_6;
let _e328=global.sky;
let _e333=r_3;
above_1=mix(_e327,(_e328*0.92f),vec3(smoothstep(0f,0.55f,_e333.y)));
let _e339=above_1;
let _e340=global.sky;
let _e343=global.fill;
let _e346=band;
let _e352=mount;
reflection_1=mix(_e339,(mix((_e340*0.5f),(_e343*0.8f),vec3(_e346.y))*0.85f),vec3(_e352));
let _e356=reflection_1;
let _e359=global.front;
let _e364=r_3;
let _e366=global.stormBank;
reflection_1=(_e356*(1f-((0.27f*_e359)*smoothstep(-0.2f,0.75f,dot(_e364.xz,_e366.xy)))));
let _e373=v_5;
let _e375=n;
nv=clamp(dot(-(_e373),_e375),0f,1f);
let _e384=nv;
f=(0.02f+(0.98f*pow((1f-_e384),5f)));
let _e401=shallow;
let _e402=deep;
let _e405=d_4;
let _e409=global.fill;
let _e412=global.beam;
let _e415=global.light;
body=(mix(_e401,_e402,vec3(smoothstep(8f,140f,_e405)))*((_e409*0.9f)+((_e412*0.55f)*max(_e415.y,0f))));
let _e424=s;
let _e426=global.light;
let _e429=s;
let _e431=global.light;
let _e436=calm;
crest=(max(0f,((_e424.x*_e426.x)+(_e429.y*_e431.z)))*_e436);
let _e439=body;
let _e444=crest;
let _e446=global.beam;
body=(_e439+(((vec3f(0.02f,0.09f,0.07f)*_e444)*_e446)*0.6f));
let _e451=body;
let _e452=reflection_1;
let _e453=f;
c_5=mix(_e451,_e452,vec3(_e453));
let _e457=global.light;
let _e458=v_5;
h_2=normalize((_e457-_e458));
let _e462=n;
let _e463=h_2;
nh=max(dot(_e462,_e463),0f);
let _e470=calm;
let _e474=global.weather;
rough=(mix(0.05f,0.16f,_e470)*(1f+(0.6f*_e474.w)));
let _e480=rough;
let _e481=rough;
let _e483=rough;
let _e485=rough;
a2_=(((_e480*_e481)*_e483)*_e485);
let _e488=a2_;
let _e490=nh;
let _e491=nh;
let _e493=a2_;
let _e499=sq((((_e490*_e491)*(_e493-1f))+1f));
lobe=(_e488/(3.14159f*_e499));
let _e503=global.light;
if(max(_e503.y,0f)>0f){
local_11=1f;
}
else{
local_11=0f;
}
let _e512=local_11;
lit_1=_e512;
let _e514=global.glow;
let _e515=lobe;
let _e517=f;
let _e523=global.weather;
let _e528=lit_1;
glint=(((((_e514*_e515)*_e517)*0.25f)*(1f-(0.9f*_e523.x)))*_e528);
let _e531=c_5;
let _e532=glint;
return(_e531+_e532);
}
fn mineral(ice:f32,wet:f32,grit:f32)->vec2f{
var ice_1:f32;
var wet_1:f32;
var grit_1:f32;
var rough_1:f32;
ice_1=ice;
wet_1=wet;
grit_1=grit;
let _e177=grit_1;
let _e181=ice_1;
rough_1=mix((0.56f+(0.28f*_e177)),0.76f,_e181);
let _e184=rough_1;
let _e187=grit_1;
let _e190=wet_1;
let _e194=ice_1;
let _e197=wet_1;
return vec2f(mix(_e184,(0.21f+(0.18f*_e187)),_e190),mix(mix(0.041f,0.018f,_e194),0.02f,_e197));
}
fn land(normal:ptr<function,vec3f>,d_5:f32,material:ptr<function,vec2f>)->vec3f{
var d_6:f32;
var fields:f32;
var cropTone:f32;
var a:vec4f;
var b:vec4f;
var n_1:f32;
var c_6:vec3f;
var cliff:f32;
var snow:f32;
d_6=d_5;
(*material)=vec2f(0.94f,0.03f);
let _e176=tint_1;
let _e181=point_1;
fields=(_e176.y*(1f-smoothstep(960f,1240f,_e181.y)));
let _e187=uv_1;
cropTone=clamp(_e187.x,0f,1f);
let _e193=point_1;
let _e197=point_1;
let _e204=textureSample(grain_t,grain_s,((_e193.xz*0.0029f)+(_e197.y*vec2f(0.00078f,0.0021f))));
a=_e204;
let _e206=point_1;
let _e210=textureSample(grain_t,grain_s,(_e206.xz*0.042f));
b=_e210;
let _e213=a;
let _e217=b;
n_1=((0.7f*_e213.x)+(0.3f*_e217.x));
let _e230=n_1;
c_6=mix(vec3f(0.16f,0.295f,0.115f),vec3f(0.527f,0.641f,0.237f),vec3(_e230));
let _e234=c_6;
let _e239=tint_1;
let _e243=d_6;
c_6=mix(_e234,vec3f(0.065f,0.215f,0.139f),vec3((_e239.x*smoothstep(30f,150f,_e243))));
let _e248=c_6;
let _e257=cropTone;
let _e260=fields;
c_6=mix(_e248,mix(vec3f(0.265f,0.413f,0.126f),vec3f(0.754f,0.623f,0.245f),vec3(_e257)),vec3(_e260));
let _e263=c_6;
let _e268=tint_1;
c_6=mix(_e263,vec3f(0.912f,0.796f,0.56f),vec3(_e268.z));
let _e275=(*normal);
let _e279=point_1;
let _e284=n_1;
cliff=smoothstep(0.09f,0.326f,(((1f-_e275.y)+(0.00021f*_e279.y))+(0.23f*(_e284-0.5f))));
let _e291=c_6;
let _e296=cliff;
c_6=mix(_e291,vec3f(0.411f,0.396f,0.389f),vec3(_e296));
let _e299=c_6;
let _e306=n_1;
let _e310=uv_1;
c_6=mix(_e299,(vec3f(0.203f,0.168f,0.16f)*(0.76f+(0.53f*_e306))),vec3(max(-(_e310.x),0f)));
let _e319=point_1;
let _e321=global.snowRise;
let _e326=n_1;
let _e333=(*normal);
snow=smoothstep(1420f,1950f,((min((_e319.y-_e321),2290f)+(1020f*(_e326-0.5f)))-(3300f*(1f-_e333.y))));
let _e340=c_6;
let _e351=n_1;
let _e355=snow;
c_6=mix(_e340,mix(vec3f(0.48f,0.593f,0.74f),vec3f(0.835f,0.884f,0.936f),vec3(smoothstep(0.29f,0.67f,_e351))),vec3(_e355));
let _e358=c_6;
let _e359=uv_1;
let _e364=n_1;
let _e368=b;
return((_e358*_e359.y)*((0.46f+(0.86f*_e364))+(0.25f*_e368.y)));
}
fn band_1(pos_2:f32,radius_1:f32,aa_1:f32)->f32{
var pos_3:f32;
var radius_2:f32;
var aa_2:f32;
pos_3=pos_2;
radius_2=radius_1;
aa_2=aa_1;
let _e176=radius_2;
let _e177=aa_2;
let _e179=radius_2;
let _e180=aa_2;
let _e182=pos_3;
let _e187=radius_2;
let _e188=aa_2;
return((1f-smoothstep((_e176-_e177),(_e179+_e180),abs(_e182)))*min(1f,(_e187/_e188)));
}
fn repeatPaint(metres:f32,period:f32,duty:f32,aa_3:f32)->f32{
var metres_1:f32;
var period_1:f32;
var duty_1:f32;
var aa_4:f32;
var t_1:f32;
var blur_1:f32;
metres_1=metres;
period_1=period;
duty_1=duty;
aa_4=aa_3;
let _e177=metres_1;
let _e178=period_1;
t_1=abs((fract((_e177/_e178))-0.5f));
let _e186=aa_4;
let _e187=period_1;
blur_1=min(0.5f,(_e186/_e187));
let _e193=duty_1;
let _e195=blur_1;
let _e198=duty_1;
let _e200=blur_1;
let _e202=t_1;
let _e205=duty_1;
let _e208=blur_1;
return mix((1f-smoothstep(((0.5f*_e193)-_e195),((0.5f*_e198)+_e200),_e202)),_e205,smoothstep(0.12f,0.48f,_e208));
}
fn asphalt(v_6:vec3f,normal_1:vec3f,worn:ptr<function,f32>)->vec3f{
var v_7:vec3f;
var normal_2:vec3f;
var g:vec4f;
var fine:vec4f;
var repair:f32;
var sharedRoad:vec3f;
var x_3:f32;
var line_1:f32;
var edge:f32;
var guide:f32;
var ink:f32;
var x_4:f32;
var stone:vec4f;
var aggregate:vec4f;
var patches:f32;
var coarse:f32;
var c_7:vec3f;
var rut:f32;
var drip:f32;
var micro:vec3f;
var w:f32;
var along:f32;
var style:i32;
var dist:f32;
var village:bool;
var yellow:bool;
var paired:bool;
var paint:f32;
var ivory:vec3f=vec3f(0.942f,0.94f,0.883f);
var local_12:f32;
var shoulder:f32;
var local_13:f32;
var local_14:f32;
var centre_1:f32;
var local_15:f32;
var duty_2:f32;
var warning:f32=0f;
var side:f32;
var aa_5:f32;
var d_7:f32;
var outline:f32;
var triangle:f32;
var giveWay:f32;
var lane:f32;
var local_16:vec3f;
var gravel:f32;
v_7=v_6;
normal_2=normal_1;
(*worn)=0f;
let _e175=kind_1;
if(_e175==39i){
{
let _e178=point_1;
let _e182=textureSample(grain_t,grain_s,(_e178.xz*0.051f));
g=_e182;
let _e184=point_1;
let _e188=textureSample(grain_t,grain_s,(_e184.xz*0.17f));
fine=_e188;
let _e190=point_1;
let _e194=noise2_((_e190.xz*0.011f));
repair=_e194;
let _e204=g;
let _e208=g;
let _e213=repair;
sharedRoad=mix(vec3f(0.15f,0.155f,0.165f),vec3f(0.405f,0.4f,0.392f),vec3((((_e204.x*0.4f)+(_e208.y*0.42f))+(_e213*0.18f))));
let _e220=sharedRoad;
let _e222=fine;
sharedRoad=(_e220+vec3((0.075f*(_e222.y-0.5f))));
let _e229=sharedRoad;
let _e234=repair;
sharedRoad=(_e229*(1f-(0.12f*smoothstep(0.55f,0.62f,_e234))));
let _e239=uv_1;
x_3=abs(_e239.x);
let _e243=x_3;
let _e248=uv_1;
let _e250=fwidth(_e248.x);
let _e254=band_1((_e243-3.54f),0.079f,max(0.008f,(_e250*0.58f)));
line_1=_e254;
let _e258=tint_1;
edge=smoothstep(1f,8f,abs(_e258.z));
let _e263=tint_1;
let _e267=tint_1;
let _e269=fwidth(_e267.y);
let _e273=band_1(_e263.y,0.072f,max(0.008f,(_e269*0.58f)));
guide=_e273;
let _e275=guide;
let _e276=tint_1;
let _e281=tint_1;
let _e283=fwidth(_e281.z);
let _e287=repeatPaint(_e276.z,5.5f,0.41f,max(0.008f,(_e283*0.55f)));
guide=(_e275*_e287);
let _e289=line_1;
let _e290=edge;
let _e292=guide;
let _e295=tint_1;
ink=max((_e289*_e290),(_e292*smoothstep(25f,32f,_e295.z)));
let _e301=sharedRoad;
let _e306=ink;
let _e309=g;
sharedRoad=mix(_e301,vec3f(0.942f,0.94f,0.883f),vec3((_e306*(0.61f+(0.38f*_e309.y)))));
let _e316=sharedRoad;
let _e323=g;
let _e328=edge;
let _e331=x_3;
let _e333=g;
return mix(_e316,(vec3f(0.55f,0.5f,0.44f)*(0.64f+(0.71f*_e323.y))),vec3((_e328*smoothstep(3.92f,4.04f,(_e331+(0.17f*(_e333.x-0.5f)))))));
}
}
let _e343=uv_1;
x_4=abs(_e343.x);
let _e347=uv_1;
let _e350=textureSample(grain_t,grain_s,(_e347*0.051f));
stone=_e350;
let _e352=uv_1;
let _e355=textureSample(grain_t,grain_s,(_e352*0.17f));
aggregate=_e355;
let _e357=uv_1;
let _e362=point_1;
let _e367=noise2_(((_e357*vec2f(0.127f,0.0083f))+(_e362.xz*0.0019f)));
patches=_e367;
let _e369=stone;
let _e373=stone;
let _e378=patches;
coarse=(((_e369.y*0.47f)+(_e373.x*0.27f))+(_e378*0.26f));
let _e391=coarse;
c_7=mix(vec3f(0.15f,0.155f,0.165f),vec3f(0.405f,0.4f,0.392f),vec3(_e391));
let _e395=x_4;
let _e399=patches;
rut=(abs(((_e395-1.84f)+(0.13f*(_e399-0.5f))))-0.755f);
let _e410=rut;
let _e411=sq(_e410);
(*worn)=exp((-8f*_e411));
let _e414=c_7;
let _e416=(*worn);
let _e421=x_4;
let _e427=aggregate;
c_7=(_e414+vec3((((0.027f*_e416)-(0.018f*exp((-24f*_e421))))+(0.082f*(_e427.y-0.5f)))));
let _e437=x_4;
let _e440=sq((_e437-1.84f));
let _e445=uv_1;
let _e450=noise2_((_e445*vec2f(0.9f,0.06f)));
drip=(exp((-7f*_e440))*(0.55f+(0.45f*_e450)));
let _e455=c_7;
let _e458=drip;
c_7=(_e455*(1f-(0.15f*_e458)));
let _e462=normal_2;
let _e463=stone;
let _e468=stone;
micro=normalize((_e462+(vec3f((_e463.z-0.5f),0f,(_e468.w-0.5f))*0.29f)));
let _e478=c_7;
let _e484=v_7;
let _e485=micro;
let _e487=global.light;
let _e495=(*worn);
c_7=(_e478+((vec3f(0.88f,0.908f,0.984f)*pow(max(0f,dot(reflect(_e484,_e485),_e487)),23f))*(0.056f+(0.063f*_e495))));
let _e501=uv_1;
let _e503=fwidth(_e501.x);
w=max(0.008f,(_e503*0.58f));
let _e509=uv_1;
let _e511=fwidth(_e509.y);
along=max(0.008f,(_e511*0.55f));
let _e516=tint_1;
style=i32((_e516.y+0.5f));
let _e522=tint_1;
dist=abs(_e522.z);
let _e526=style;
village=(_e526==4i);
let _e530=style;
yellow=(_e530==1i);
let _e534=yellow;
let _e535=style;
paired=(_e534||(_e535==5i));
let _e542=stone;
let _e547=aggregate;
let _e554=aggregate;
paint=clamp((((0.61f+(0.4f*_e542.y))+(0.22f*_e547.y))-(0.46f*smoothstep(0.72f,0.92f,_e554.x))),0f,1f);
let _e568=x_4;
let _e571=village;
if _e571{
local_12=0.056f;
}
else{
local_12=0.079f;
}
let _e575=local_12;
let _e576=w;
let _e577=band_1((_e568-3.54f),_e575,_e576);
shoulder=_e577;
let _e579=village;
if _e579{
let _e580=shoulder;
let _e581=uv_1;
let _e585=along;
let _e586=repeatPaint(_e581.y,4f,0.57f,_e585);
shoulder=(_e580*_e586);
}
let _e588=paired;
if _e588{
let _e589=x_4;
local_13=(_e589-0.125f);
}
else{
let _e592=x_4;
local_13=_e592;
}
let _e594=local_13;
let _e595=paired;
if _e595{
local_14=0.057f;
}
else{
local_14=0.069f;
}
let _e599=local_14;
let _e600=w;
let _e601=band_1(_e594,_e599,_e600);
centre_1=_e601;
let _e603=village;
if _e603{
centre_1=0f;
}
else{
let _e605=style;
let _e608=style;
if((_e605==0i)||(_e608==3i)){
{
let _e612=style;
if(_e612==3i){
local_15=0.66f;
}
else{
local_15=0.33f;
}
let _e618=local_15;
duty_2=_e618;
let _e620=centre_1;
let _e622=uv_1;
let _e625=duty_2;
let _e626=along;
let _e627=repeatPaint(_e622.y,9f,_e625,_e626);
let _e630=dist;
centre_1=(_e620*mix(1f,_e627,smoothstep(22f,39f,_e630)));
}
}
}
let _e636=dist;
if(_e636<38f){
{
let _e639=uv_1;
let _e641=tint_1;
side=(_e639.x*sign(_e641.z));
let _e646=along;
aa_5=min(_e646,0.35f);
let _e650=dist;
d_7=(_e650-10f);
let _e654=side;
let _e661=d_7;
let _e664=d_7;
outline=max(((abs((_e654-1.8f))-0.63f)+(0.235f*_e661)),(abs(_e664)-1.35f));
let _e670=outline;
let _e672=w;
let _e674=aa_5;
let _e677=band_1(_e670,0.085f,(_e672+(0.24f*_e674)));
triangle=_e677;
let _e679=dist;
let _e683=aa_5;
let _e684=band_1((_e679-3f),0.16f,_e683);
let _e685=side;
let _e688=w;
let _e689=repeatPaint(_e685,0.82f,0.65f,_e688);
giveWay=(_e684*_e689);
let _e694=w;
let _e696=side;
let _e700=w;
let _e703=side;
lane=(smoothstep(0.16f,(0.16f+_e694),_e696)*(1f-smoothstep((3.4f-_e700),3.4f,_e703)));
let _e708=triangle;
let _e709=giveWay;
let _e711=lane;
warning=(max(_e708,_e709)*_e711);
let _e713=centre_1;
let _e715=aa_5;
let _e718=aa_5;
let _e720=dist;
centre_1=(_e713*smoothstep((2.4f-_e715),(2.4f+_e718),_e720));
let _e723=shoulder;
let _e725=aa_5;
let _e728=aa_5;
let _e730=dist;
shoulder=(_e723*smoothstep((0.8f-_e725),(0.8f+_e728),_e730));
}
}
let _e733=c_7;
let _e734=ivory;
let _e735=shoulder;
let _e736=warning;
let _e738=paint;
c_7=mix(_e733,_e734,vec3((max(_e735,_e736)*_e738)));
let _e742=c_7;
let _e743=yellow;
if _e743{
local_16=vec3f(1f,0.739f,0.139f);
}
else{
let _e748=ivory;
local_16=_e748;
}
let _e750=local_16;
let _e751=centre_1;
let _e752=paint;
c_7=mix(_e742,_e750,vec3((_e751*_e752)));
let _e758=x_4;
let _e760=aggregate;
gravel=smoothstep(3.91f,4.04f,(_e758+(0.23f*(_e760.x-0.5f))));
let _e768=c_7;
let _e775=stone;
let _e780=gravel;
c_7=mix(_e768,(vec3f(0.553f,0.509f,0.437f)*(0.64f+(0.71f*_e775.y))),vec3(_e780));
let _e783=c_7;
let _e784=tint_1;
return(_e783*_e784.x);
}
fn roadMoisture(normal_3:vec3f,exposure:f32,worn_1:f32)->vec3f{
var normal_4:vec3f;
var exposure_1:f32;
var worn_2:f32;
var x_5:f32;
var water:f32;
var paved:bool;
var local_17:f32;
var local_18:f32;
var local_19:f32;
var drainage:f32;
var local_20:f32;
var edge_1:f32;
var shade:f32;
var wetness:f32;
var film_1:f32;
var pool:f32=0f;
var basin:vec2f;
var depth_2:f32;
var levelRoad:f32;
var low_1:f32;
var gutter:f32;
var wet_2:f32;
normal_4=normal_3;
exposure_1=exposure;
worn_2=worn_1;
let _e175=uv_1;
x_5=abs(_e175.x);
let _e179=global.roadFilm;
water=_e179.x;
let _e182=kind_1;
let _e185=kind_1;
paved=((_e182==5i)||(_e185==32i));
let _e190=kind_1;
if(_e190==20i){
local_19=0.39f;
}
else{
let _e194=kind_1;
if(_e194==16i){
local_18=0.68f;
}
else{
let _e198=kind_1;
if(_e198==29i){
local_17=0.82f;
}
else{
local_17=1f;
}
let _e204=local_17;
local_18=_e204;
}
let _e206=local_18;
local_19=_e206;
}
let _e208=local_19;
drainage=_e208;
let _e210=paved;
if _e210{
let _e213=x_5;
local_20=smoothstep(2.97f,3.72f,_e213);
}
else{
local_20=0f;
}
let _e217=local_20;
edge_1=_e217;
let _e220=exposure_1;
shade=(1f-clamp(_e220,0f,1f));
let _e226=point_1;
let _e230=noise2_((_e226.xz*0.018f));
let _e232=water;
wetness=(_e230+(0.15f*_e232));
let _e236=wetness;
let _e238=shade;
let _e241=edge_1;
let _e245=worn_2;
let _e250=water;
wetness=(_e236+((((0.14f*_e238)+(0.12f*_e241))-(0.17f*_e245))*(1f-(0.77f*_e250))));
let _e257=wetness;
film_1=smoothstep(0.29f,0.69f,_e257);
let _e262=paved;
if _e262{
{
let _e263=uv_1;
let _e268=point_1;
basin=((_e263*vec2f(0.132f,0.032f))+(_e268.zx*0.0051f));
let _e274=basin;
let _e275=noise2_(_e274);
let _e277=basin;
let _e280=noise2_((_e277*3.8f));
let _e284=water;
depth_2=((_e275+(0.16f*_e280))+(0.1f*_e284));
let _e291=normal_4;
levelRoad=(1f-smoothstep(0.018f,0.062f,length(_e291.xz)));
let _e298=worn_2;
let _e300=x_5;
let _e305=band_1((_e300-3.31f),0.23f,0.18f);
low_1=max((0.79f*_e298),_e305);
let _e308=levelRoad;
let _e309=low_1;
let _e313=water;
let _e317=global.roadFilm;
let _e323=depth_2;
pool=((((_e308*_e309)*smoothstep(0.25f,0.72f,_e313))*(1f-_e317.y))*smoothstep(0.588f,0.71f,_e323));
let _e326=x_5;
let _e331=band_1((_e326-3.64f),0.084f,0.16f);
let _e333=levelRoad;
let _e336=global.weather;
gutter=((_e331*(1f-_e333))*_e336.x);
let _e340=film_1;
let _e341=pool;
let _e342=gutter;
film_1=max(_e340,max(_e341,_e342));
}
}
let _e345=water;
let _e346=global.roadFilm;
let _e350=global.shelter;
let _e355=film_1;
let _e359=pool;
wet_2=((max(_e345,_e346.y)*(1f-_e350))*((0.35f+(0.45f*_e355))+(0.2f*_e359)));
let _e364=film_1;
let _e365=drainage;
let _e367=pool;
let _e368=wet_2;
let _e369=drainage;
return vec3f((_e364*_e365),_e367,(_e368*_e369));
}
fn cavity()->f32{
var p_7:vec3f;
var between:f32;
var perch:f32;
var crank:f32;
var neck:f32;
var seams:f32;
var legs:f32;
let _e169=localPos_1;
p_7=_e169;
let _e174=p_7;
between=(1f-smoothstep(0.016f,0.135f,abs(_e174.x)));
let _e180=p_7;
let _e187=p_7;
perch=dot((_e180.yz-vec2f(0.94f,-0.206f)),(_e187.yz-vec2f(0.94f,-0.206f)));
let _e196=p_7;
let _e202=p_7;
crank=dot((_e196.yz-vec2f(0.277f,0f)),(_e202.yz-vec2f(0.277f,0f)));
let _e210=p_7;
let _e216=p_7;
neck=dot((_e210.yz-vec2f(1.4f,0.297f)),(_e216.yz-vec2f(1.4f,0.297f)));
let _e228=perch;
let _e236=crank;
let _e245=neck;
seams=(((0.29f*(1f-smoothstep(0.002f,0.029f,_e228)))+(0.19f*(1f-smoothstep(0.001f,0.034f,_e236))))+(0.26f*(1f-smoothstep(0.001f,0.018f,_e245))));
let _e254=p_7;
legs=(1f-smoothstep(0.35f,1.2f,_e254.y));
let _e260=between;
let _e262=legs;
let _e264=seams;
let _e272=p_7;
return((1f-(_e260*((0.13f*_e262)+_e264)))*(0.54f+(0.46f*smoothstep(0.008f,0.116f,_e272.y))));
}
fn microfacet(nh_1:f32,nv_1:f32,facing_3:f32,rough_2:f32)->f32{
var nh_2:f32;
var nv_2:f32;
var facing_4:f32;
var rough_3:f32;
var a2_1:f32;
var distribution:f32;
var smith:f32;
nh_2=nh_1;
nv_2=nv_1;
facing_4=facing_3;
rough_3=rough_2;
let _e178=rough_3;
let _e179=sq(_e178);
let _e180=sq(_e179);
a2_1=max(0.002f,_e180);
let _e183=a2_1;
let _e187=a2_1;
let _e189=nh_2;
let _e190=sq(_e189);
let _e193=sq((1f-((1f-_e187)*_e190)));
distribution=(_e183/(3.141593f*_e193));
let _e198=nv_2;
let _e199=a2_1;
let _e201=a2_1;
let _e203=facing_4;
let _e204=sq(_e203);
let _e209=facing_4;
let _e210=a2_1;
let _e212=a2_1;
let _e214=nv_2;
let _e215=sq(_e214);
smith=(0.5f/((_e198*sqrt((_e199+((1f-_e201)*_e204))))+(_e209*sqrt((_e210+((1f-_e212)*_e215))))));
let _e223=distribution;
let _e224=smith;
let _e226=facing_4;
return((_e223*_e224)*_e226);
}
fn lacquer(base:vec3f,n_2:vec3f,v_8:vec3f,facing_5:f32,lit_2:f32,haze_7:vec3f)->vec3f{
var base_1:vec3f;
var n_3:vec3f;
var v_9:vec3f;
var facing_6:f32;
var lit_3:f32;
var haze_8:vec3f;
var lens:bool;
var metal:bool;
var carbon:bool;
var frame:bool;
var flake:bool;
var laminate:bool;
var local_21:f32;
var local_22:f32;
var local_23:f32;
var local_24:f32;
var local_25:f32;
var rough_4:f32;
var roughAA:f32;
var nv_3:f32;
var local_26:f32;
var coat:f32;
var local_27:f32;
var local_28:f32;
var local_29:f32;
var local_30:f32;
var local_31:f32;
var f0_:f32;
var edge_2:f32;
var fresnel:f32;
var h_3:vec3f;
var nh_3:f32;
var glint_1:f32;
var polish:f32;
var reflected:vec3f;
var bounce:vec3f;
var q_7:vec2f;
var twill:vec2f;
var resolve:f32;
var warp:f32;
var fibres:f32;
var tex:vec2f;
var detail:f32;
base_1=base;
n_3=n_2;
v_9=v_8;
facing_6=facing_5;
lit_3=lit_2;
haze_8=haze_7;
let _e181=kind_1;
lens=(_e181==42i);
let _e185=kind_1;
let _e188=kind_1;
metal=((_e185==43i)||(_e188==36i));
let _e193=kind_1;
carbon=(_e193==44i);
let _e197=kind_1;
let _e200=uv_1;
frame=((_e197==46i)&&(_e200.y<0.5f));
let _e206=frame;
let _e207=actors[actorSlot()].finish;
flake=(_e206&&(_e207.y==1f));
let _e213=frame;
let _e214=actors[actorSlot()].finish;
laminate=(_e213&&(_e214.y==2f));
let _e220=lens;
if _e220{
local_25=0.088f;
}
else{
let _e222=metal;
if _e222{
local_24=0.27f;
}
else{
let _e224=carbon;
if _e224{
local_23=0.33f;
}
else{
let _e226=kind_1;
if(_e226==46i){
let _e229=flake;
if _e229{
local_21=0.195f;
}
else{
local_21=0.14f;
}
let _e233=local_21;
let _e235=actors[actorSlot()].finish;
local_22=(_e233+(0.255f*_e235.x));
}
else{
local_22=0.22f;
}
let _e241=local_22;
local_23=_e241;
}
let _e243=local_23;
local_24=_e243;
}
let _e245=local_24;
local_25=_e245;
}
let _e247=local_25;
rough_4=_e247;
let _e249=n_3;
let _e250=fwidth(_e249);
roughAA=clamp((length(_e250)*0.12f),0f,0.24f);
let _e259=rough_4;
let _e260=roughAA;
rough_4=min(0.95f,(_e259+_e260));
let _e263=n_3;
let _e264=v_9;
nv_3=clamp(abs(dot(_e263,_e264)),0.04f,1f);
let _e271=kind_1;
if(_e271==46i){
let _e275=actors[actorSlot()].finish;
local_26=(1f-(_e275.x*0.33f));
}
else{
local_26=1f;
}
let _e282=local_26;
coat=_e282;
let _e284=lens;
if _e284{
local_31=0.4f;
}
else{
let _e286=metal;
if _e286{
local_30=0.62f;
}
else{
let _e288=carbon;
if _e288{
local_29=0.052f;
}
else{
let _e290=flake;
if _e290{
local_28=0.36f;
}
else{
let _e292=laminate;
if _e292{
local_27=0.065f;
}
else{
local_27=0.04f;
}
let _e296=local_27;
local_28=_e296;
}
let _e298=local_28;
local_29=_e298;
}
let _e300=local_29;
local_30=_e300;
}
let _e302=local_30;
local_31=_e302;
}
let _e304=local_31;
f0_=_e304;
let _e307=nv_3;
edge_2=pow((1f-_e307),5f);
let _e312=f0_;
let _e314=edge_2;
fresnel=mix(_e312,1f,_e314);
let _e317=global.light;
let _e318=v_9;
h_3=(_e317-_e318);
let _e321=h_3;
let _e323=h_3;
let _e324=h_3;
h_3=(_e321*inverseSqrt(max(0.000001f,dot(_e323,_e324))));
let _e329=n_3;
let _e330=h_3;
nh_3=clamp(dot(_e329,_e330),0f,1f);
let _e337=nh_3;
let _e338=nv_3;
let _e339=facing_6;
let _e340=rough_4;
let _e341=microfacet(_e337,_e338,_e339,_e340);
let _e342=fresnel;
glint_1=min(1.3f,(_e341*_e342));
let _e347=rough_4;
let _e351=coat;
polish=((1f-(_e347*0.81f))*_e351);
let _e354=v_9;
let _e355=n_3;
let _e357=rough_4;
let _e358=haze_8;
let _e359=environment(reflect(_e354,_e355),_e357,_e358);
reflected=_e359;
let _e361=reflected;
let _e362=fresnel;
let _e365=polish;
bounce=((_e361*sqrt(_e362))*_e365);
let _e368=lens;
if _e368{
let _e369=bounce;
let _e370=tint_1;
let _e378=edge_2;
bounce=(_e369*mix((_e370+vec3(0.41f)),vec3f(0.32f,1.16f,1.4f),vec3(_e378)));
}
let _e382=flake;
if _e382{
{
let _e383=bounce;
let _e386=tint_1;
let _e392=edge_2;
bounce=(_e383*mix((vec3(0.24f)+(1.04f*_e386)),vec3(1f),vec3(_e392)));
let _e396=base_1;
let _e400=nv_3;
base_1=(_e396*(1f+(0.13f*(1f-_e400))));
}
}
else{
let _e405=laminate;
if _e405{
{
let _e406=localPos_1;
let _e408=localPos_1;
q_7=(_e406.yz+(_e408.x*vec2f(0.77f,-0.64f)));
let _e417=q_7;
let _e419=q_7;
let _e422=q_7;
let _e424=q_7;
twill=(vec2f((_e417.x+_e419.y),(_e422.x-_e424.y))*94f);
let _e434=twill;
let _e435=fwidth(_e434);
resolve=(1f-smoothstep(0.14f,0.69f,length(_e435)));
let _e440=twill;
let _e445=twill;
warp=(sin((_e440.x*6.283f))+sin((_e445.y*6.283f)));
let _e457=warp;
fibres=mix(0.73f,1.27f,smoothstep(-0.28f,0.28f,_e457));
let _e465=base_1;
let _e470=fibres;
let _e471=resolve;
base_1=((vec3f(0.042f,0.051f,0.069f)+(_e465*0.13f))*mix(1f,_e470,_e471));
let _e474=bounce;
let _e477=resolve;
let _e479=warp;
bounce=(_e474*(0.79f+((0.21f*_e477)*_e479)));
}
}
else{
let _e483=carbon;
if _e483{
{
let _e484=localPos_1;
let _e490=localPos_1;
tex=((_e484.xy+(vec2f(0.53f,-0.71f)*_e490.z))*590f);
let _e500=tex;
let _e501=fwidth(_e500);
detail=(1f-smoothstep(0.26f,2.74f,length(_e501)));
let _e506=base_1;
let _e509=detail;
let _e511=tex;
let _e513=tex;
let _e518=tex;
let _e520=tex;
base_1=(_e506*(1f+(((0.19f*_e509)*sin((_e511.x+_e513.y)))*sin((_e518.x-_e520.y)))));
}
}
}
}
let _e527=base_1;
let _e529=fresnel;
let _e530=polish;
let _e534=bounce;
let _e536=global.glow;
let _e537=lit_3;
let _e539=glint_1;
let _e541=polish;
return(((_e527*(1f-(_e529*_e530)))+_e534)+(((_e536*_e537)*_e539)*_e541));
}
fn main_1(){
var v_10:vec3f;
var d_8:f32;
var sun_2:f32;
var haze_9:vec3f;
var marine:f32;
var air:vec3f;
var q_8:vec3f;
var along_1:f32;
var crossRoad:f32;
var reach_1:f32;
var radius_3:f32;
var height:f32;
var radius_4:f32;
var axle:f32;
var tyre:f32;
var ambient:f32;
var streak_1:f32;
var spread:f32;
var density_1:f32;
var alpha:f32;
var alpha_1:f32;
var cloud:f32;
var blanket:f32;
var sunlight:f32;
var c_8:vec3f;
var leaf:vec4f;
var scatter:f32;
var frost:f32;
var across:f32;
var key_1:f32;
var frostLine:f32;
var wall_1:vec2f;
var macro_:f32;
var grainy:f32;
var fault:f32;
var grains:f32;
var ledge:f32;
var bounce_1:f32;
var flow:vec2f;
var n_4:f32;
var magma:f32;
var veins:f32;
var breakup:f32;
var heat:f32;
var ink_1:f32;
var selected:bool;
var local_32:vec3f;
var panel:vec3f;
var local_33:vec3f;
var text:vec3f;
var foam:f32;
var n_5:vec3f;
var dotL:f32;
var facing_7:f32;
var local_34:f32;
var lit_4:f32;
var fresnel_1:f32;
var spec:f32;
var worn_3:f32=0f;
var material_1:vec2f=vec2f(0.94f,0.03f);
var drift_2:f32;
var level:f32;
var cover:f32;
var block:vec2f;
var blur_2:f32;
var edge_3:vec2f;
var joint:f32;
var stone_1:f32;
var paving:vec3f;
var border:f32;
var grit_2:vec4f;
var track:f32;
var y_1:f32;
var wood:vec2f;
var grainWidth:f32;
var joint_1:f32;
var strip_1:f32;
var tiles:vec2f;
var lines:f32;
var tile:vec2f;
var block_1:vec2f;
var blur_3:f32;
var chip:f32;
var joint_2:vec2f;
var seam:f32;
var rock:vec2f;
var grainRock:vec4f;
var grit_3:vec4f;
var cleft:f32;
var bare:vec3f;
var adhesion:f32;
var cap:f32;
var damp:f32;
var link:f32;
var style_1:f32;
var diagonal:f32;
var chevron:f32;
var ink_2:vec3f;
var tip:f32;
var indirect:vec3f;
var diffuse:f32;
var roadway:bool;
var moisture:vec3f;
var filmWater:f32;
var pool_1:f32;
var wet_3:f32;
var r_4:vec3f;
var reflection_2:vec3f;
var ripple:vec2f;
var q_9:vec2f;
var reflected_1:vec3f;
var clouds_1:f32;
var frostUV:vec2f;
var frost_1:f32;
var crust:f32;
var alpha_2:f32;
var nh_4:f32;
var nv_4:f32;
var ggx:f32;
var smith_1:f32;
var layer:f32;
var drift_3:f32;
var local_35:f32;
var bank_1:f32;
var delta:vec2f;
var along_2:f32;
var across_1:f32;
var axle_1:f32;
var contact:f32;
var ambient_1:f32;
var lamp:vec2f;
var ray_2:vec2f;
var t_2:f32;
var shift:vec2f;
var axis_1:vec2f;
var behind:f32;
var spread_1:f32;
var width:f32;
var streak_2:f32;
var strength:f32;
var night_1:f32;
var cone:f32;
var flame:f32;
var radius_5:f32;
var edge_4:f32;
var handle:f32;
var cup:f32;
var base_2:f32;
var steam_1:f32;
var ink_3:f32;
var white:f32;
var tile_1:vec2f;
var cell_1:vec2f;
var f_1:vec2f;
var seed:vec4f;
var aa_6:vec2f;
var mullion:f32;
var spandrel:f32;
var pane:f32;
var along_3:vec3f;
var gn:vec3f;
var r_5:vec3f;
var fr:f32;
var reflection_3:vec3f;
var blind:f32;
var room:vec3f;
var enabled:f32;
var glass:vec3f;
var frame_1:vec3f;
var r_6:vec3f;
var glass_1:vec3f;
var grid:vec2f;
var width_1:f32;
var hole:f32;
var blend:f32;
var pitch:f32;
var ridge:f32;
var seam_1:f32;
var contrast:f32;
var tread:f32;
var motion:f32;
var moving:f32;
var local_36:f32;
var local_37:f32;
var wisp:f32;
var detail_1:f32;
var edge_5:f32;
var local_38:f32;
var fibre:f32;
var weave:f32;
var crease:f32;
var tension:f32;
var fold:f32;
var filtered:f32;
var offset:vec2f;
var r_7:f32;
var phase:f32;
var bend:f32;
var angle:f32;
var across_2:f32;
var rock_1:f32;
var channel:f32;
var width_2:f32;
var hot:f32;
var split:f32;
var margin:f32;
var rim_2:f32;
var vein:f32;
var core:f32;
var heat_1:f32;
var spread_2:f32;
var delta_1:vec2f;
var side_1:f32;
var facing_8:f32;
var warm:f32;
var veil_1:f32;
var lit_5:f32;
var air_1:f32;
var valleyMist:f32;
var fog:f32;
var into:f32;
var veil_2:f32;
var h_4:f32;
var q_10:vec2f;
var top:f32;
var density_2:f32;
var cap_1:vec3f;
let _e169=point_1;
let _e170=global.eye;
v_10=(_e169-_e170);
let _e173=v_10;
d_8=length(_e173);
let _e176=v_10;
let _e178=d_8;
v_10=(_e176/vec3(max(0.0001f,_e178)));
let _e183=v_10;
let _e184=global.light;
sun_2=max(0f,dot(_e183,_e184));
let _e188=global.horizon;
let _e189=global.glow;
let _e190=sun_2;
haze_9=mix(_e188,_e189,vec3((pow(_e190,5f)*0.64f)));
let _e198=haze_9;
let _e204=global.fill;
let _e208=global.weather;
haze_9=mix(_e198,(vec3f(0.57f,0.63f,0.68f)*(vec3(0.43f)+_e204)),vec3((_e208.y*0.73f)));
let _e214=global.seaAir;
let _e217=d_8;
marine=(_e214*smoothstep(175f,950f,_e217));
let _e221=kind_1;
let _e224=marine;
if((_e221==1i)||(_e224>=1f)){
{
let _e228=v_10;
let _e229=sun_2;
let _e230=haze_9;
let _e231=skyColour(_e228,_e229,_e230);
air=_e231;
let _e233=air;
let _e234=v_10;
let _e236=plume(_e233,_e234,30000f);
let _e237=film(_e236);
pixel=vec4f(_e237.x,_e237.y,_e237.z,1f);
return;
}
}
let _e243=global.bore;
let _e247=kind_1;
let _e250=kind_1;
let _e254=kind_1;
let _e259=point_1;
let _e261=global.bore;
if(((_e243.w>0f)&&(((_e247==3i)||(_e250==4i))||(_e254==69i)))&&(abs((_e259.y-_e261.y))<60f)){
{
let _e268=point_1;
let _e269=global.bore;
q_8=(_e268-_e269.xyz);
let _e273=q_8;
let _e275=global.boreAxis;
along_1=dot(_e273.xz,_e275.xz);
let _e279=q_8;
let _e281=global.boreAxis;
let _e284=global.boreAxis;
crossRoad=abs(dot(_e279.xz,vec2f(-(_e281.z),_e284.x)));
let _e290=global.bore;
let _e292=along_1;
reach_1=(_e290.w-abs(_e292));
let _e300=reach_1;
radius_3=mix(6f,22f,smoothstep(45f,115f,_e300));
let _e304=q_8;
let _e306=along_1;
let _e307=global.boreAxis;
height=(_e304.y-(_e306*_e307.y));
let _e312=kind_1;
let _e315=d_8;
let _e319=crossRoad;
let _e323=reach_1;
if((((_e312==69i)&&(_e315<96f))&&(_e319<32f))&&(_e323> -30f)){
discard;
}
let _e328=reach_1;
let _e331=height;
let _e336=crossRoad;
let _e337=sq(_e336);
let _e339=height;
let _e343=sq(max(0f,(_e339-2.4f)));
let _e345=radius_3;
let _e346=sq(_e345);
if(((_e328>0f)&&(_e331> -2f))&&((_e337+_e343)<_e346)){
discard;
}
}
}
let _e349=kind_1;
if(_e349==70i){
{
let _e352=uv_1;
let _e353=uv_1;
radius_4=dot(_e352,_e353);
let _e356=radius_4;
if(_e356>1f){
discard;
}
let _e359=tint_1;
let _e362=radius_4;
let _e366=film((_e359*(1.45f-(0.72f*_e362))));
pixel=vec4f(_e366.x,_e366.y,_e366.z,1f);
return;
}
}
let _e372=kind_1;
if(_e372==60i){
{
let _e375=uv_1;
let _e380=uv_1;
axle=min(abs((_e375.y+0.428f)),abs((_e380.y-0.582f)));
let _e390=uv_1;
let _e394=sq((_e390.x*9f));
let _e395=axle;
let _e398=sq((_e395*5.3f));
tyre=(1f-smoothstep(0f,1f,(_e394+_e398)));
let _e406=uv_1;
let _e410=sq((_e406.x*1.85f));
let _e411=uv_1;
let _e415=sq((_e411.y*0.83f));
ambient=(1f-smoothstep(0f,1f,(_e410+_e415)));
let _e423=tint_1;
let _e426=ambient;
let _e429=tyre;
pixel=vec4f(0.026f,0.043f,0.082f,(_e423.x*((0.19f*_e426)+(0.49f*_e429))));
return;
}
}
let _e434=kind_1;
if(_e434==61i){
{
let _e440=uv_1;
let _e443=uv_1;
streak_1=(1f-smoothstep(0f,1f,(abs(_e440.x)+abs(_e443.y))));
let _e452=point_1;
let _e456=noise2_((_e452.xz*0.19f));
spread=smoothstep(0.14f,0.86f,_e456);
let _e462=tint_1;
let _e464=streak_1;
let _e466=spread;
let _e470=global.twilight;
pixel=vec4f(0.95f,0.12f,0.031f,(((_e462.x*_e464)*_e466)*(0.24f+(0.44f*_e470))));
return;
}
}
let _e475=kind_1;
if(_e475==52i){
{
let _e481=uv_1;
let _e482=uv_1;
density_1=(1f-smoothstep(0f,1f,dot(_e481,_e482)));
let _e488=global.fill;
let _e491=global.glow;
let _e494=film(((0.72f*_e488)+(0.36f*_e491)));
let _e496=tint_1;
let _e499=density_1;
let _e501=actorFade();
pixel=vec4f(_e494.x,_e494.y,_e494.z,(((0.19f*_e496.x)*_e499)*_e501));
return;
}
}
let _e507=kind_1;
if(_e507==31i){
{
let _e510=tint_1;
let _e512=global.roadFilm;
let _e518=uv_1;
let _e519=uv_1;
alpha=((_e510.x*_e512.x)*(1f-smoothstep(0.04f,1f,dot(_e518,_e519))));
let _e526=global.fill;
let _e529=global.glow;
let _e532=film(((0.68f*_e526)+(0.4f*_e529)));
let _e533=alpha;
let _e536=actorFade();
pixel=vec4f(_e532.x,_e532.y,_e532.z,((_e533*0.48f)*_e536));
return;
}
}
let _e542=kind_1;
if(_e542==7i){
{
let _e548=uv_1;
let _e549=uv_1;
alpha_1=(1f-smoothstep(0.04f,1f,dot(_e548,_e549)));
let _e554=tint_1;
if(_e554.y>0.5f){
{
let _e558=global.weather;
let _e560=global.front;
let _e563=global.weather;
cloud=max(_e558.x,max((_e560*0.72f),(_e563.y*0.61f)));
let _e570=alpha_1;
let _e573=d_8;
let _e575=visibility(_e573,0.5f);
let _e582=cloud;
alpha_1=(_e570*((0.23f+(0.77f*_e575))*(1f-(0.87f*smoothstep(0.06f,0.97f,_e582)))));
}
}
let _e591=alpha_1;
let _e592=tint_1;
let _e597=global.twilight;
let _e601=actorFade();
pixel=vec4f(0.026f,0.043f,0.082f,(((_e591*_e592.x)*(1f-(0.32f*_e597)))*_e601));
return;
}
}
let _e604=point_1;
let _e605=global.light;
let _e606=cloudUV(_e604,_e605);
let _e607=cloudCover(_e606);
blanket=_e607;
let _e612=global.front;
let _e617=blanket;
sunlight=(1f-((0.36f+(0.14f*_e612))*smoothstep(0.45f,0.66f,_e617)));
let _e622=sunlight;
let _e625=global.shelter;
let _e630=d_8;
sunlight=(_e622*(1f-((0.8f*_e625)*(1f-smoothstep(4f,54f,_e630)))));
let _e636=tint_1;
c_8=_e636;
let _e638=kind_1;
if(_e638==2i){
{
let _e641=v_10;
let _e642=d_8;
let _e643=haze_9;
let _e644=lake(_e641,_e642,_e643);
c_8=_e644;
}
}
else{
let _e645=kind_1;
if(_e645==6i){
{
let _e648=uv_1;
let _e651=textureSampleBias(forest_t,forest_s,_e648,-0.53f);
leaf=_e651;
let _e653=leaf;
if(_e653.w<0.44f){
discard;
}
let _e659=sun_2;
let _e663=N_1;
scatter=((0.61f+(0.43f*_e659))+(0.23f*_e663.y));
let _e670=N_1;
let _e677=global.roadFilm;
frost=(smoothstep(0.3f,0.92f,_e670.y)*(1f-smoothstep(-1f,3f,_e677.z)));
let _e683=leaf;
let _e685=tint_1;
let _e687=global.fill;
let _e690=global.beam;
let _e691=scatter;
let _e693=sunlight;
let _e698=leaf;
c_8=(((_e683.xyz*_e685)*((_e687*0.82f)+((_e690*_e691)*_e693)))/vec3(max(0.51f,_e698.w)));
let _e703=uv_1;
across=((fract((_e703.x*4f))-0.5f)*2f);
let _e713=global.light;
let _e715=v_10;
let _e718=v_10;
let _e725=global.twilight;
key_1=(dot(_e713.xz,normalize(vec2f(-(_e715.z),_e718.x)))*(1f-(0.6f*_e725)));
let _e730=c_8;
let _e733=across;
let _e735=key_1;
let _e737=sunlight;
let _e741=key_1;
c_8=(_e730*((1f+(((0.36f*_e733)*_e735)*_e737))-(0.08f*abs(_e741))));
let _e746=c_8;
let _e747=global.glow;
let _e748=sunlight;
let _e752=global.weather;
let _e757=sun_2;
let _e763=leaf;
c_8=(_e746+((((_e747*_e748)*(0.071f+(0.13f*_e752.z)))*pow(_e757,5f))*smoothstep(0.23f,0.85f,_e763.w)));
let _e768=c_8;
let _e774=global.fill;
let _e778=global.weather;
let _e780=frost;
c_8=mix(_e768,(vec3f(0.79f,0.86f,0.92f)*(vec3(0.3f)+_e774)),vec3(((_e778.z*_e780)*0.8f)));
let _e786=global.season;
if(_e786==1f){
let _e789=c_8;
let _e790=c_8;
let _e794=c_8;
let _e798=c_8;
let _e805=point_1;
c_8=mix(_e789,vec3f((_e790.y*1.99f),(_e794.y*0.84f),(_e798.z*0.64f)),vec3((0.55f+(0.33f*sin((_e805.x*0.8f))))));
}
let _e814=global.season;
if(_e814==2f){
{
let _e819=point_1;
let _e821=global.snowRise;
frostLine=smoothstep(235f,485f,(_e819.y-_e821));
let _e825=c_8;
let _e831=global.fill;
let _e835=frostLine;
let _e838=c_8;
c_8=mix(_e825,(vec3f(0.785f,0.857f,0.93f)*(vec3(0.27f)+_e831)),vec3(((_e835*smoothstep(0.23f,0.6f,_e838.y))*0.92f)));
}
}
let _e846=global.season;
if(_e846==3f){
let _e849=c_8;
c_8=(_e849*vec3f(1.17f,1.13f,0.88f));
}
}
}
else{
let _e855=kind_1;
if(_e855==67i){
{
let _e858=uv_1;
wall_1=(_e858*vec2f(0.048f,0.087f));
let _e864=wall_1;
let _e867=noise2_((_e864*0.16f));
macro_=_e867;
let _e869=wall_1;
let _e871=macro_;
let _e875=noise2_((_e869+vec2((0.061f*_e871))));
grainy=_e875;
let _e879=grainy;
fault=smoothstep(0.012f,0.087f,abs((_e879-0.485f)));
let _e885=wall_1;
let _e888=noise2_((_e885*3.14f));
grains=_e888;
let _e891=uv_1;
let _e895=uv_1;
let _e900=macro_;
ledge=sin((((1.5f*_e891.y)+(0.38f*_e895.x))+(12f*_e900)));
let _e905=tint_1;
let _e913=grainy;
let _e917=macro_;
let _e921=grains;
let _e925=ledge;
let _e931=fault;
c_8=(((_e905*vec3f(0.65f,0.8f,1.03f))*((((0.14f+(0.31f*_e913))+(0.18f*_e917))+(0.47f*_e921))+(0.084f*_e925)))*(0.62f+(0.38f*_e931)));
let _e938=uv_1;
bounce_1=(1f-smoothstep(0.4f,10f,_e938.y));
let _e943=c_8;
let _e948=bounce_1;
let _e952=grainy;
c_8=(_e943+((vec3f(0.26f,0.065f,0.011f)*_e948)*(0.25f+(0.92f*_e952))));
}
}
else{
let _e957=kind_1;
if(_e957==68i){
{
let _e960=uv_1;
flow=(_e960*vec2f(0.036f,0.083f));
let _e966=flow;
let _e969=global.time;
let _e976=noise2_(((_e966*0.33f)+vec2f((-(_e969)*0.008f),0f)));
n_4=_e976;
let _e978=flow;
let _e980=n_4;
let _e982=global.time;
let _e986=n_4;
let _e991=noise2_((_e978+vec2f(((0.18f*_e980)-(_e982*0.025f)),(_e986*0.12f))));
magma=_e991;
let _e996=magma;
veins=(1f-smoothstep(0.012f,0.125f,abs((_e996-0.48f))));
let _e1004=flow;
let _e1006=global.time;
let _e1010=magma;
let _e1015=noise2_(((2.8f*_e1004)+vec2f((-(_e1006)*0.082f),(_e1010*0.27f))));
breakup=_e1015;
let _e1019=n_4;
let _e1022=magma;
let _e1027=breakup;
heat=smoothstep(0.27f,0.68f,(((_e1019*0.41f)+(_e1022*0.42f))+(0.17f*_e1027)));
let _e1036=tint_1;
let _e1039=heat;
let _e1046=veins;
c_8=(mix(vec3f(0.105f,0.035f,0.032f),(_e1036*1.27f),vec3(_e1039))+(vec3f(0.9f,0.55f,0.11f)*_e1046));
}
}
else{
let _e1049=kind_1;
if(_e1049==66i){
{
let _e1052=uv_1;
let _e1055=textureSampleBias(forest_t,forest_s,_e1052,-0.65f);
ink_1=_e1055.w;
let _e1058=tint_1;
selected=(_e1058.x>0.5f);
let _e1063=selected;
if _e1063{
local_32=vec3f(0.37f,0.99f,0.82f);
}
else{
local_32=vec3f(0.017f,0.15f,0.214f);
}
let _e1073=local_32;
panel=_e1073;
let _e1075=selected;
if _e1075{
local_33=vec3f(0.006f,0.074f,0.096f);
}
else{
local_33=vec3f(0.93f,0.97f,0.98f);
}
let _e1085=local_33;
text=_e1085;
let _e1087=panel;
let _e1088=text;
let _e1089=ink_1;
let _e1094=global.fill;
let _e1099=global.beam;
let _e1101=sunlight;
c_8=(mix(_e1087,_e1088,vec3(_e1089))*((vec3(0.88f)+(0.17f*_e1094))+((0.16f*_e1099)*_e1101)));
}
}
else{
let _e1105=kind_1;
if(_e1105==27i){
{
let _e1109=point_1;
let _e1111=point_1;
let _e1116=point_1;
let _e1119=global.time;
let _e1124=textureSample(grain_t,grain_s,vec2f((0.15f*(_e1109.x+_e1111.z)),((0.026f*_e1116.y)+(_e1119*0.17f))));
foam=_e1124.x;
let _e1137=foam;
let _e1141=global.fill;
let _e1143=global.beam;
c_8=(mix(vec3f(0.17f,0.46f,0.6f),vec3f(0.96f,0.99f,1f),vec3(smoothstep(0.28f,0.72f,_e1137)))*(_e1141+(0.37f*_e1143)));
}
}
else{
{
let _e1147=N_1;
n_5=normalize(_e1147);
let _e1150=n_5;
let _e1151=global.light;
dotL=dot(_e1150,_e1151);
let _e1155=dotL;
facing_7=max(0f,_e1155);
let _e1158=sunlight;
let _e1159=d_8;
let _e1160=kind_1;
let _e1163=kind_1;
if((_e1160==0i)||(_e1163==11i)){
local_34=0.16f;
}
else{
let _e1168=facing_7;
local_34=_e1168;
}
let _e1170=local_34;
let _e1171=visibility(_e1159,_e1170);
lit_4=(_e1158*_e1171);
let _e1176=v_10;
let _e1177=n_5;
fresnel_1=pow((1f-min(1f,abs(dot(_e1176,_e1177)))),3f);
let _e1185=v_10;
let _e1186=n_5;
let _e1188=global.light;
spec=max(dot(reflect(_e1185,_e1186),_e1188),0f);
let _e1199=kind_1;
let _e1202=kind_1;
if((_e1199==3i)||(_e1202==4i)){
{
let _e1206=kind_1;
let _e1209=d_8;
if((_e1206==4i)&&(_e1209<299f)){
discard;
}
let _e1214=d_8;
let _e1218=land((&n_5),_e1214,(&material_1));
c_8=_e1218;
let _e1220=n_5;
let _e1221=global.light;
facing_7=max(0f,dot(_e1220,_e1221));
let _e1224=global.season;
if(_e1224==1f){
let _e1227=c_8;
c_8=(_e1227*vec3f(1.18f,0.915f,0.77f));
}
let _e1233=global.season;
if(_e1233==2f){
{
let _e1236=point_1;
let _e1240=point_1;
let _e1246=noise2_(((_e1236.xz*0.014f)+vec2((_e1240.y*0.024f))));
drift_2=_e1246;
let _e1248=point_1;
let _e1250=global.snowRise;
let _e1253=drift_2;
level=((_e1248.y-_e1250)+(124f*(_e1253-0.5f)));
let _e1261=n_5;
let _e1264=drift_2;
let _e1272=level;
cover=(smoothstep(0.68f,0.99f,(_e1261.y+(0.21f*(_e1264-0.5f))))*smoothstep(235f,485f,_e1272));
let _e1276=c_8;
let _e1283=drift_2;
let _e1287=cover;
c_8=mix(_e1276,(vec3f(0.748f,0.829f,0.91f)*(0.78f+(0.39f*_e1283))),vec3((_e1287*0.94f)));
let _e1292=material_1;
let _e1296=cover;
material_1=mix(_e1292,vec2f(0.79f,0.018f),vec2(_e1296));
}
}
let _e1299=global.season;
if(_e1299==3f){
let _e1302=c_8;
c_8=(_e1302*vec3f(0.98f,1.075f,1.05f));
}
}
}
else{
let _e1308=kind_1;
let _e1311=kind_1;
let _e1315=kind_1;
if(((_e1308==5i)||(_e1311==32i))||(_e1315==39i)){
{
let _e1319=v_10;
let _e1320=n_5;
let _e1323=asphalt(_e1319,_e1320,(&worn_3));
c_8=_e1323;
}
}
else{
let _e1324=kind_1;
if(_e1324==29i){
{
let _e1327=uv_1;
block=(_e1327*vec2f(4.7f,6.8f));
let _e1335=block;
let _e1336=fwidth(_e1335);
blur_2=smoothstep(0.3f,1f,length(_e1336));
let _e1341=block;
let _e1344=block;
let _e1346=floor(_e1344.y);
block.x=(_e1341.x+(0.5f*(_e1346-(floor((_e1346/2f))*2f))));
let _e1354=block;
edge_3=abs(((fract(_e1354)*2f)-vec2(1f)));
let _e1365=edge_3;
let _e1366=edge_3;
let _e1368=edge_3;
joint=smoothstep(0.74f,1.02f,length(((_e1365*_e1366)*_e1368)));
let _e1373=block;
let _e1377=noise2_((floor(_e1373)*0.019f));
stone_1=_e1377;
let _e1387=stone_1;
paving=mix(vec3f(0.236f,0.223f,0.21f),vec3f(0.525f,0.515f,0.472f),vec3(_e1387));
let _e1391=paving;
let _e1394=joint;
let _e1402=blur_2;
c_8=mix((_e1391*(1f-(0.4f*_e1394))),vec3f(0.338f,0.331f,0.314f),vec3(_e1402));
let _e1405=c_8;
let _e1408=point_1;
let _e1412=noise2_((_e1408.xz*0.28f));
c_8=(_e1405*(0.78f+(0.38f*_e1412)));
let _e1416=uv_1;
border=abs((abs(_e1416.x)-3.72f));
let _e1423=c_8;
let _e1424=c_8;
let _e1427=border;
let _e1430=uv_1;
let _e1432=fwidth(_e1430.x);
let _e1434=band_1(_e1427,0.19f,max(0.018f,_e1432));
c_8=mix(_e1423,(_e1424*1.44f),vec3(_e1434));
}
}
else{
let _e1437=kind_1;
if(_e1437==20i){
{
let _e1440=point_1;
let _e1444=textureSample(grain_t,grain_s,(_e1440.xz*0.17f));
grit_2=_e1444;
let _e1455=grit_2;
let _e1459=grit_2;
c_8=mix(vec3f(0.288f,0.212f,0.159f),vec3f(0.84f,0.73f,0.51f),vec3(((0.6f*_e1455.x)+(0.4f*_e1459.y))));
let _e1465=uv_1;
let _e1471=grit_2;
track=abs(((abs(_e1465.x)-1.73f)+(0.09f*(_e1471.x-0.5f))));
let _e1479=c_8;
let _e1484=track;
c_8=(_e1479*(0.78f+(0.22f*smoothstep(0.08f,0.45f,abs((_e1484-0.64f))))));
let _e1492=c_8;
let _e1497=uv_1;
let _e1502=grit_2;
c_8=(_e1492*(1f+((0.26f*smoothstep(3.04f,4.37f,abs(_e1497.x)))*(_e1502.x-0.26f))));
}
}
else{
let _e1509=kind_1;
if(_e1509==16i){
{
let _e1512=uv_1;
y_1=(_e1512.y*4.4f);
let _e1517=uv_1;
let _e1521=y_1;
wood=vec2f((_e1517.x*0.022f),(_e1521*0.18f));
let _e1528=y_1;
let _e1529=fwidth(_e1528);
grainWidth=max(0.01f,(0.5f*_e1529));
let _e1534=grainWidth;
let _e1537=grainWidth;
let _e1539=y_1;
let _e1548=grainWidth;
joint_1=mix(smoothstep((0.039f-_e1534),(0.056f+_e1537),abs((fract(_e1539)-0.5f))),0.92f,smoothstep(0.08f,0.42f,_e1548));
let _e1560=wood;
let _e1561=noise2_(_e1560);
c_8=mix(vec3f(0.349f,0.273f,0.231f),vec3f(0.71f,0.59f,0.436f),vec3(_e1561));
let _e1564=c_8;
let _e1567=joint_1;
let _e1571=wood;
let _e1572=textureSample(grain_t,grain_s,_e1571);
c_8=(_e1564*((0.58f+(0.36f*_e1567))+(0.16f*_e1572.y)));
let _e1577=c_8;
let _e1582=uv_1;
c_8=(_e1577*(1f-(0.35f*smoothstep(3.45f,4.48f,abs(_e1582.x)))));
let _e1589=uv_1;
let _e1596=uv_1;
let _e1598=fwidth(_e1596.x);
let _e1600=band_1((abs(_e1589.x)-3.66f),0.103f,max(0.01f,_e1598));
strip_1=_e1600;
let _e1602=c_8;
let _e1607=strip_1;
let _e1608=joint_1;
c_8=mix(_e1602,vec3f(0.852f,0.737f,0.451f),vec3(((_e1607*_e1608)*0.81f)));
}
}
else{
let _e1614=kind_1;
if(_e1614==10i){
{
let _e1617=point_1;
let _e1619=n_5;
let _e1621=n_5;
let _e1628=point_1;
tiles=vec2f((dot(_e1617.xz,vec2f(_e1619.z,-(_e1621.x)))*4.3f),(_e1628.y*6f));
let _e1636=tiles;
let _e1638=fwidth(_e1636.y);
lines=smoothstep(0.27f,1.7f,_e1638);
let _e1641=tiles;
tile=fract(_e1641);
let _e1644=c_8;
let _e1649=tile;
let _e1657=tile;
let _e1663=lines;
c_8=(_e1644*mix(((0.59f+(0.21f*smoothstep(0f,0.21f,_e1649.x)))+(0.21f*smoothstep(0.03f,0.31f,_e1657.y))),0.94f,_e1663));
}
}
else{
let _e1666=kind_1;
if(_e1666==11i){
{
let _e1669=c_8;
let _e1672=point_1;
let _e1679=point_1;
let _e1683=noise2_(((_e1672.xz*0.041f)+(vec2f(0.26f,0.08f)*_e1679.y)));
c_8=(_e1669*(0.92f+(0.12f*_e1683)));
}
}
else{
let _e1687=kind_1;
if(_e1687==63i){
{
let _e1690=uv_1;
block_1=(_e1690*vec2f(1.23f,2.78f));
let _e1698=block_1;
let _e1699=fwidth(_e1698);
blur_3=smoothstep(0.16f,0.94f,length(_e1699));
let _e1704=block_1;
let _e1707=block_1;
let _e1709=floor(_e1707.y);
block_1.x=(_e1704.x+(0.5f*(_e1709-(floor((_e1709/2f))*2f))));
let _e1717=block_1;
let _e1721=noise2_((floor(_e1717)*0.074f));
chip=_e1721;
let _e1723=block_1;
joint_2=abs((fract(_e1723)-vec2(0.5f)));
let _e1732=joint_2;
let _e1734=joint_2;
seam=smoothstep(0.437f,0.49f,max(_e1732.x,_e1734.y));
let _e1739=c_8;
let _e1742=chip;
let _e1746=seam;
let _e1750=blur_3;
let _e1754=point_1;
let _e1758=noise2_((_e1754.xz*0.17f));
c_8=(_e1739*(mix(((0.72f+(0.54f*_e1742))-(0.29f*_e1746)),0.94f,_e1750)*(0.76f+(0.46f*_e1758))));
let _e1763=c_8;
let _e1767=global.roadFilm;
let _e1774=uv_1;
c_8=(_e1763*(1f-((0.22f+(0.32f*_e1767.x))*(1f-smoothstep(0.06f,0.52f,_e1774.y)))));
}
}
else{
let _e1781=kind_1;
if(_e1781==19i){
{
let _e1784=point_1;
let _e1788=point_1;
let _e1793=point_1;
let _e1795=point_1;
let _e1800=point_1;
rock=vec2f(((_e1784.x*0.94f)+(_e1788.z*0.34f)),((_e1793.y+(_e1795.x*0.21f))-(_e1800.z*0.47f)));
let _e1807=rock;
let _e1810=textureSample(grain_t,grain_s,(_e1807*0.016f));
grainRock=_e1810;
let _e1812=rock;
let _e1815=grainRock;
let _e1821=textureSample(grain_t,grain_s,((_e1812*0.19f)+vec2((_e1815.x*0.063f))));
grit_3=_e1821;
let _e1823=rock;
let _e1827=grainRock;
let _e1833=grit_3;
cleft=abs((fract((((_e1823.y*0.81f)+(_e1827.x*1.71f))+(0.23f*_e1833.x)))-0.5f));
let _e1842=c_8;
bare=_e1842;
let _e1844=c_8;
let _e1847=grainRock;
let _e1852=grit_3;
let _e1860=cleft;
c_8=(_e1844*(((0.41f+(0.86f*_e1847.y))+(0.57f*_e1852.x))-(0.23f*(1f-smoothstep(0.01f,0.11f,_e1860)))));
let _e1866=n_5;
let _e1869=grainRock;
let _e1876=grit_3;
adhesion=((_e1866.y+(0.76f*(_e1869.x-0.5f)))+(0.4f*(_e1876.y-0.5f)));
let _e1885=adhesion;
let _e1889=point_1;
let _e1891=global.snowRise;
let _e1894=grainRock;
cap=(smoothstep(0.46f,0.92f,_e1885)*smoothstep(1310f,1910f,((_e1889.y-_e1891)+(230f*(_e1894.y-0.5f)))));
let _e1903=c_8;
let _e1910=grit_3;
let _e1915=cap;
c_8=mix(_e1903,(vec3f(0.717f,0.797f,0.895f)*(0.77f+(0.48f*_e1910.x))),vec3(_e1915));
let _e1918=global.roadFilm;
let _e1921=cap;
let _e1926=grainRock;
damp=((_e1918.x*(1f-_e1921))*(0.76f-(0.38f*_e1926.x)));
let _e1932=cap;
let _e1933=damp;
let _e1934=grit_3;
let _e1936=mineral(_e1932,_e1933,_e1934.x);
material_1=_e1936;
let _e1937=c_8;
let _e1940=damp;
c_8=(_e1937*(1f-(0.34f*_e1940)));
}
}
else{
let _e1944=kind_1;
if(_e1944==33i){
{
let _e1955=uv_1;
let _e1956=numberInk(_e1955);
c_8=mix(vec3f(0.989f,0.983f,0.923f),vec3f(0.045f,0.069f,0.103f),vec3(_e1956));
let _e1959=uv_1;
if(_e1959.y>0.9f){
c_8=vec3f(0.98f,0.32f,0.09f);
}
}
}
else{
let _e1967=kind_1;
if(_e1967==36i){
{
let _e1974=uv_1;
link=(0.34f+(0.83f*smoothstep(0.07f,0.21f,abs((fract(_e1974.x)-0.5f)))));
let _e1984=c_8;
let _e1985=link;
let _e1989=uv_1;
let _e1991=fwidth(_e1989.x);
c_8=(_e1984*mix(_e1985,0.93f,smoothstep(0.19f,0.5f,_e1991)));
}
}
else{
let _e1995=kind_1;
if(_e1995==17i){
{
let _e1998=actors[actorSlot()].kitIndex;
style_1=_e1998;
let _e2000=uv_1;
let _e2003=uv_1;
diagonal=(_e2000.y+(0.55f*_e2003.x));
let _e2008=uv_1;
let _e2011=uv_1;
chevron=(_e2008.y+(0.68f*abs(_e2011.x)));
let _e2021=actors[actorSlot()].trim;
let _e2023=actors[actorSlot()].trim;
ink_2=mix(vec3f(0.049f,0.068f,0.133f),_e2021.xyz,vec3(_e2023.w));
let _e2028=style_1;
if(_e2028==1f){
let _e2031=c_8;
let _e2032=ink_2;
let _e2036=uv_1;
c_8=mix(_e2031,_e2032,vec3(((1f-smoothstep(0.04f,0.047f,abs((_e2036.y-0.065f))))*0.9f)));
}
let _e2047=style_1;
if(_e2047==2f){
let _e2050=c_8;
let _e2051=ink_2;
let _e2055=uv_1;
c_8=mix(_e2050,_e2051,vec3(smoothstep(-0.003f,0.003f,_e2055.x)));
}
let _e2060=style_1;
if(_e2060==3f){
let _e2063=c_8;
let _e2064=ink_2;
let _e2068=diagonal;
c_8=mix(_e2063,_e2064,vec3((0.76f*smoothstep(0.01f,0.02f,sin((_e2068*51f))))));
}
let _e2076=style_1;
if(_e2076==4f){
{
let _e2079=ink_2;
let _e2080=c_8;
let _e2083=chevron;
c_8=mix(_e2079,_e2080,vec3(smoothstep(0.092f,0.098f,_e2083)));
let _e2087=c_8;
let _e2095=chevron;
c_8=mix(_e2087,vec3f(1f,0.66f,0.17f),vec3((1f-smoothstep(0.009f,0.013f,abs((_e2095-0.124f))))));
}
}
let _e2103=style_1;
if(_e2103==5f){
let _e2106=c_8;
let _e2107=ink_2;
let _e2112=uv_1;
c_8=mix(_e2106,_e2107,vec3((0.92f*(1f-smoothstep(0.19f,0.23f,abs((fract(((_e2112.y*7f)+0.35f))-0.5f)))))));
}
let _e2127=style_1;
if(_e2127==6f){
let _e2130=c_8;
let _e2131=ink_2;
let _e2136=uv_1;
c_8=mix(_e2130,_e2131,vec3((0.94f*smoothstep(0.32f,-0.02f,_e2136.y))));
}
let _e2142=style_1;
if(_e2142==7f){
let _e2145=c_8;
let _e2146=ink_2;
let _e2150=uv_1;
c_8=mix(_e2145,_e2146,vec3((0.92f*smoothstep(0.088f,0.1f,abs(_e2150.x)))));
}
let _e2157=style_1;
if(_e2157==0f){
let _e2160=c_8;
let _e2166=uv_1;
c_8=(_e2160*(0.79f+(0.27f*smoothstep(-0.14f,0.12f,_e2166.y))));
}
}
}
else{
let _e2172=kind_1;
if(_e2172==9i){
{
let _e2175=uv_1;
let _e2177=uv_1;
tip=(_e2175.y*_e2177.y);
let _e2181=c_8;
let _e2184=c_8;
let _e2190=tip;
let _e2195=uv_1;
c_8=(mix((_e2181*0.42f),(_e2184*vec3f(1.12f,1.08f,0.9f)),vec3(_e2190))*(0.9f+(0.2f*_e2195.y)));
let _e2200=c_8;
let _e2203=tip;
let _e2205=point_1;
let _e2206=global.eye;
let _e2209=global.light;
c_8=(_e2200*(1f+((0.6f*_e2203)*pow(max(dot(normalize((_e2205-_e2206)),_e2209),0f),3f))));
}
}
}
}
}
}
}
}
}
}
}
}
}
}
let _e2218=global.fill;
let _e2221=n_5;
let _e2231=n_5;
indirect=((_e2218*(0.77f+(0.23f*_e2221.y)))+(vec3f(0.081f,0.049f,0.018f)*(1f-_e2231.y)));
let _e2237=facing_7;
diffuse=_e2237;
let _e2239=kind_1;
if(_e2239==15i){
let _e2243=dotL;
diffuse=max(0f,((_e2243+0.24f)/1.24f));
}
else{
let _e2249=kind_1;
let _e2252=kind_1;
if((_e2249==14i)||(_e2252==17i)){
let _e2257=dotL;
diffuse=max(0f,((_e2257+0.12f)/1.12f));
}
}
let _e2263=lit_4;
let _e2265=global.weather;
lit_4=(_e2263*(1f-(_e2265.x*0.69f)));
let _e2271=c_8;
let _e2272=indirect;
let _e2273=lit_4;
let _e2274=diffuse;
let _e2276=global.beam;
c_8=(_e2271*(_e2272+((_e2273*_e2274)*_e2276)));
let _e2280=kind_1;
let _e2283=kind_1;
let _e2287=kind_1;
let _e2291=kind_1;
let _e2295=kind_1;
let _e2299=kind_1;
roadway=((((((_e2280==5i)||(_e2283==16i))||(_e2287==20i))||(_e2291==29i))||(_e2295==32i))||(_e2299==39i));
let _e2304=roadway;
let _e2305=global.roadFilm;
let _e2307=global.roadFilm;
if(_e2304&&(max(_e2305.x,_e2307.y)>0.001f)){
{
let _e2313=n_5;
let _e2314=lit_4;
let _e2315=worn_3;
let _e2316=roadMoisture(_e2313,_e2314,_e2315);
moisture=_e2316;
let _e2318=moisture;
filmWater=_e2318.x;
let _e2321=moisture;
pool_1=_e2321.y;
let _e2324=moisture;
wet_3=_e2324.z;
let _e2327=v_10;
let _e2328=n_5;
r_4=reflect(_e2327,_e2328);
let _e2331=haze_9;
let _e2332=global.sky;
let _e2335=r_4;
reflection_2=mix(_e2331,_e2332,vec3(smoothstep(0f,0.44f,_e2335.y)));
let _e2341=pool_1;
let _e2344=d_8;
let _e2348=global.ranges;
if(((_e2341>0.02f)&&(_e2344<75f))&&(_e2348.w<1f)){
{
let _e2354=point_1;
let _e2359=global.time;
let _e2364=textureSample(grain_t,grain_s,((_e2354.xz*0.24f)+vec2f(0f,(_e2359*0.085f))));
let _e2370=global.weather;
let _e2372=global.weather;
let _e2377=global.roadFilm;
ripple=(((0.038f*(_e2364.zw-vec2(0.5f)))*(_e2370.x-_e2372.z))*(1f-_e2377.y));
let _e2382=v_10;
let _e2383=n_5;
let _e2384=ripple;
let _e2387=ripple;
r_4=reflect(_e2382,normalize((_e2383+vec3f(_e2384.x,0f,_e2387.y))));
let _e2393=point_1;
let _e2394=r_4;
let _e2395=cloudUV(_e2393,_e2394);
q_9=_e2395;
let _e2397=r_4;
let _e2399=haze_9;
let _e2400=environment(_e2397,0.073f,_e2399);
reflected_1=_e2400;
let _e2404=q_9;
let _e2405=cloudCover(_e2404);
let _e2409=r_4;
clouds_1=(smoothstep(0.45f,0.66f,_e2405)*smoothstep(0.09f,0.43f,_e2409.y));
let _e2414=reflection_2;
let _e2415=reflected_1;
let _e2416=haze_9;
let _e2417=clouds_1;
let _e2420=pool_1;
let _e2422=global.ranges;
reflection_2=mix(_e2414,mix(_e2415,_e2416,vec3(_e2417)),vec3((_e2420*(1f-_e2422.w))));
}
}
let _e2428=c_8;
let _e2430=wet_3;
let _e2435=reflection_2;
let _e2436=wet_3;
let _e2439=fresnel_1;
let _e2443=pool_1;
c_8=mix((_e2428*(1f-(_e2430*0.37f))),_e2435,vec3((_e2436*((0.04f+(0.61f*_e2439))+(0.26f*_e2443)))));
let _e2449=global.roadFilm;
if(_e2449.y>0.01f){
{
let _e2461=point_1;
frostUV=(mat2x2f(vec2f(0.8f,0.6f),vec2f(-0.6f,0.8f))*_e2461.xz);
let _e2466=frostUV;
let _e2471=noise2_((_e2466*vec2f(0.067f,0.034f)));
let _e2474=point_1;
let _e2478=noise2_((_e2474.xz*0.173f));
frost_1=((0.68f*_e2471)+(0.32f*_e2478));
let _e2484=frost_1;
let _e2486=filmWater;
crust=smoothstep(0.38f,0.78f,(_e2484+(0.16f*_e2486)));
let _e2491=c_8;
let _e2496=global.fill;
let _e2498=lit_4;
let _e2500=global.beam;
let _e2504=global.roadFilm;
let _e2506=crust;
let _e2509=global.shelter;
c_8=mix(_e2491,(vec3f(0.75f,0.86f,0.97f)*(_e2496+((0.24f*_e2498)*_e2500))),vec3((((_e2504.y*_e2506)*(1f-_e2509))*0.42f)));
}
}
let _e2518=filmWater;
alpha_2=mix(0.24f,0.12f,_e2518);
let _e2521=alpha_2;
let _e2523=pool_1;
alpha_2=mix(_e2521,0.047f,_e2523);
let _e2525=n_5;
let _e2526=global.light;
let _e2527=v_10;
let _e2531=global.light;
let _e2532=v_10;
let _e2534=global.light;
let _e2535=v_10;
nh_4=clamp((dot(_e2525,(_e2526-_e2527))*inverseSqrt(max(0.00001f,dot((_e2531-_e2532),(_e2534-_e2535))))),0f,1f);
let _e2546=n_5;
let _e2547=v_10;
nv_4=max(0.06f,abs(dot(_e2546,_e2547)));
let _e2552=alpha_2;
let _e2553=sq(_e2552);
let _e2557=alpha_2;
let _e2558=sq(_e2557);
let _e2560=nh_4;
let _e2561=sq(_e2560);
let _e2564=sq((1f-((1f-_e2558)*_e2561)));
ggx=(_e2553/(3.14159f*_e2564));
let _e2568=nv_4;
let _e2569=alpha_2;
let _e2571=alpha_2;
let _e2573=nv_4;
let _e2577=facing_7;
let _e2579=alpha_2;
let _e2581=alpha_2;
let _e2583=facing_7;
smith_1=(((_e2568/(_e2569+((1f-_e2571)*_e2573)))*_e2577)/(_e2579+((1f-_e2581)*_e2583)));
let _e2588=c_8;
let _e2589=global.glow;
let _e2590=lit_4;
let _e2592=wet_3;
let _e2597=fresnel_1;
let _e2600=ggx;
let _e2602=smith_1;
let _e2605=nv_4;
c_8=(_e2588+(((_e2589*_e2590)*_e2592)*min(0.94f,((((0.019f+(0.16f*_e2597))*_e2600)*_e2602)/(4f*_e2605)))));
}
}
let _e2611=global.weather;
let _e2615=kind_1;
let _e2618=kind_1;
let _e2622=roadway;
if((_e2611.z>0.01f)&&(((_e2615==3i)||(_e2618==4i))||_e2622)){
{
let _e2625=global.weather;
let _e2629=n_5;
layer=(_e2625.z*smoothstep(0.36f,0.92f,_e2629.y));
let _e2634=roadway;
if _e2634{
let _e2635=layer;
let _e2638=uv_1;
layer=(_e2635*smoothstep(2.4f,4.6f,abs(_e2638.x)));
}
let _e2643=kind_1;
if(_e2643==39i){
let _e2646=layer;
let _e2649=tint_1;
layer=(_e2646*smoothstep(1f,8f,abs(_e2649.z)));
}
let _e2654=point_1;
let _e2658=point_1;
let _e2664=noise2_(((_e2654.xz*0.057f)+vec2((_e2658.y*0.029f))));
drift_3=_e2664;
let _e2666=roadway;
if _e2666{
let _e2669=drift_3;
local_35=smoothstep(0.32f,0.63f,_e2669);
}
else{
local_35=0.5f;
}
let _e2673=local_35;
bank_1=_e2673;
let _e2675=c_8;
let _e2681=lit_4;
let _e2682=global.beam;
let _e2688=global.fill;
let _e2695=drift_3;
let _e2699=layer;
let _e2702=bank_1;
c_8=mix(_e2675,((vec3f(0.82f,0.88f,0.95f)*((vec3(0.31f)+((_e2681*_e2682)*0.31f))+(_e2688*0.51f)))*(0.74f+(0.44f*_e2695))),vec3((_e2699*(0.74f+(0.26f*_e2702)))));
}
}
let _e2708=roadway;
let _e2709=d_8;
if(_e2708&&(_e2709<75f)){
{
let _e2713=point_1;
let _e2715=global.headlamp;
delta=(_e2713.xz-_e2715.xy);
let _e2719=delta;
let _e2720=global.headlamp;
let _e2724=n_5;
along_2=(dot(_e2719,_e2720.zw)/max(0.65f,_e2724.y));
let _e2729=delta;
let _e2730=global.headlamp;
let _e2733=global.headlamp;
across_1=abs(dot(_e2729,vec2f(-(_e2730.w),_e2733.z)));
let _e2739=along_2;
let _e2743=along_2;
axle_1=min(abs((_e2739+0.428f)),abs((_e2743-0.582f)));
let _e2752=across_1;
let _e2755=sq((_e2752*9f));
let _e2756=axle_1;
let _e2759=sq((_e2756*5.3f));
contact=(1f-smoothstep(0f,1f,(_e2755+_e2759)));
let _e2767=across_1;
let _e2770=sq((_e2767*1.85f));
let _e2771=along_2;
let _e2774=sq((_e2771*0.83f));
ambient_1=(1f-smoothstep(0f,1f,(_e2770+_e2774)));
let _e2779=c_8;
let _e2782=ambient_1;
let _e2786=contact;
c_8=(_e2779*((1f-(0.21f*_e2782))-(0.54f*_e2786)));
let _e2790=global.roadFilm;
let _e2794=along_2;
let _e2799=along_2;
let _e2804=across_1;
if((((_e2790.x>0.01f)&&(_e2794< -0.22f))&&(_e2799> -4.5f))&&(_e2804<2f)){
{
let _e2808=global.headlamp;
let _e2811=global.headlamp;
let _e2814=n_5;
let _e2819=n_5;
lamp=((_e2808.xy-((0.233f*_e2811.zw)*_e2814.y))-(0.874f*_e2819.xz));
let _e2824=global.eye;
let _e2826=lamp;
ray_2=(_e2824.xz-_e2826);
let _e2831=global.eye;
let _e2832=point_1;
let _e2834=n_5;
t_2=(0.874f/(max(0.04f,dot((_e2831-_e2832),_e2834))+0.874f));
let _e2841=point_1;
let _e2843=lamp;
let _e2844=t_2;
let _e2845=ray_2;
shift=(_e2841.xz-(_e2843+(_e2844*_e2845)));
let _e2850=ray_2;
let _e2852=ray_2;
let _e2853=ray_2;
axis_1=(_e2850*inverseSqrt(max(0.001f,dot(_e2852,_e2853))));
let _e2860=global.headlamp;
let _e2863=axis_1;
behind=max(0f,dot(-(_e2860.zw),_e2863));
let _e2869=point_1;
let _e2873=noise2_((_e2869.xz*0.19f));
spread_1=smoothstep(0.14f,0.86f,_e2873);
let _e2876=shift;
let _e2877=axis_1;
let _e2880=axis_1;
width=abs(dot(_e2876,vec2f(-(_e2877.y),_e2880.x)));
let _e2889=width;
let _e2891=shift;
let _e2892=axis_1;
streak_2=(1f-smoothstep(0f,0.21f,(_e2889+(0.18f*abs(dot(_e2891,_e2892))))));
let _e2900=global.roadFilm;
let _e2903=global.shelter;
let _e2906=spread_1;
let _e2908=streak_2;
let _e2910=behind;
strength=((((_e2900.x*(1f-_e2903))*_e2906)*_e2908)*_e2910);
let _e2913=c_8;
let _e2918=strength;
let _e2922=global.twilight;
let _e2926=global.weather;
c_8=(_e2913+((vec3f(0.58f,0.042f,0.008f)*_e2918)*((0.21f+(0.69f*_e2922))+(0.1f*_e2926.x))));
}
}
let _e2932=global.shelter;
let _e2936=global.sky;
let _e2938=global.sky;
night_1=max(_e2932,(1f-smoothstep(0.09f,0.44f,(_e2936.x+_e2938.y))));
let _e2948=across_1;
let _e2949=along_2;
let _e2957=along_2;
let _e2963=along_2;
cone=(((1f-smoothstep(0.04f,0.29f,(_e2948/max(_e2949,1f))))*smoothstep(0.8f,4f,_e2957))*(1f-smoothstep(12f,34f,_e2963)));
let _e2968=c_8;
let _e2973=cone;
let _e2975=night_1;
c_8=(_e2968+((vec3f(0.37f,0.406f,0.45f)*_e2973)*_e2975));
}
}
let _e2978=kind_1;
let _e2981=global.twilight;
if((_e2978==11i)&&(_e2981>0.35f)){
let _e2985=c_8;
let _e2986=global.glow;
let _e2989=point_1;
let _e2997=global.twilight;
c_8=(_e2985+((_e2986*(0.16f+(0.21f*cos((_e2989.y*1.63f)))))*_e2997));
}
let _e3000=kind_1;
if(_e3000==23i){
let _e3003=c_8;
let _e3004=tint_1;
let _e3006=global.twilight;
c_8=(_e3003+(_e3004*(0.46f+(_e3006*1.8f))));
}
let _e3012=kind_1;
let _e3015=uv_1;
if((_e3012==41i)&&(_e3015.y>2f)){
{
let _e3020=uv_1;
let _e3025=uv_1;
flame=(_e3020.x*(1f-smoothstep(4f,25f,_e3025.y)));
let _e3031=c_8;
let _e3032=tint_1;
let _e3039=flame;
let _e3041=global.twilight;
c_8=(_e3031+((_e3032*vec3f(1f,0.646f,0.3f))*(0.19f+(_e3039*(0.57f+(_e3041*1.73f))))));
}
}
let _e3049=kind_1;
if(_e3049==40i){
{
let _e3052=uv_1;
radius_5=length(_e3052);
let _e3055=radius_5;
if(_e3055>0.99f){
discard;
}
let _e3059=radius_5;
let _e3060=fwidth(_e3059);
edge_4=max(0.012f,_e3060);
let _e3063=uv_1;
handle=(abs((length((_e3063-vec2f(0.358f,-0.088f)))-0.151f))-0.047f);
let _e3076=uv_1;
let _e3089=uv_1;
cup=max((length(((_e3076-vec2f(-0.05f,0.066f))*vec2f(1f,0.92f)))-0.419f),(_e3089.y-0.065f));
let _e3095=uv_1;
let _e3100=uv_1;
base_2=max((abs(_e3095.x)-0.529f),(abs((_e3100.y+0.479f))-0.047f));
let _e3109=uv_1;
let _e3116=uv_1;
let _e3121=uv_1;
let _e3127=((_e3116.x+0.108f)+(0.037f*sin((_e3121.y*13f))));
steam_1=max((abs((_e3109.y-0.402f))-0.191f),(abs(((_e3127-(floor((_e3127/0.219f))*0.219f))-0.109f))-0.036f));
let _e3140=steam_1;
let _e3141=uv_1;
steam_1=max(_e3140,(abs(_e3141.x)-0.321f));
let _e3147=handle;
let _e3148=cup;
let _e3150=steam_1;
let _e3151=base_2;
ink_3=min(min(_e3147,_e3148),min(_e3150,_e3151));
let _e3156=edge_4;
let _e3158=edge_4;
let _e3159=ink_3;
let _e3160=radius_5;
white=(1f-smoothstep(-(_e3156),_e3158,min(_e3159,(abs((_e3160-0.864f))-0.036f))));
let _e3170=c_8;
let _e3171=tint_1;
let _e3180=global.twilight;
let _e3185=white;
c_8=mix((_e3170+(_e3171*0.25f)),(vec3f(1f,0.937f,0.812f)*(1.2f+(_e3180*0.95f))),vec3(_e3185));
}
}
let _e3188=kind_1;
if(_e3188==28i){
let _e3191=c_8;
let _e3192=tint_1;
let _e3195=global.twilight;
c_8=(_e3191+(_e3192*(0.16f+(0.22f*_e3195))));
}
let _e3200=kind_1;
if(_e3200==24i){
{
let _e3203=point_1;
let _e3205=n_5;
let _e3207=n_5;
let _e3214=point_1;
tile_1=vec2f((dot(_e3203.xz,vec2f(_e3205.z,-(_e3207.x)))*0.38f),(_e3214.y*0.32f));
let _e3220=tile_1;
cell_1=floor(_e3220);
let _e3223=tile_1;
f_1=fract(_e3223);
let _e3226=cell_1;
let _e3235=textureSampleBias(grain_t,grain_s,((_e3226+vec2(0.5f))/vec2(512f)),-8f);
seed=_e3235;
let _e3237=tile_1;
let _e3238=fwidth(_e3237);
aa_6=(_e3238+vec2(0.002f));
let _e3245=aa_6;
let _e3248=f_1;
let _e3251=f_1;
mullion=smoothstep(0.035f,(0.035f+_e3245.x),min(_e3248.x,(1f-_e3251.x)));
let _e3259=aa_6;
let _e3262=f_1;
let _e3267=aa_6;
let _e3271=f_1;
spandrel=(smoothstep(0.22f,(0.22f+_e3259.y),_e3262.y)*smoothstep(0.02f,(0.02f+_e3267.y),(1f-_e3271.y)));
let _e3277=mullion;
let _e3278=spandrel;
pane=(_e3277*_e3278);
let _e3281=n_5;
let _e3284=n_5;
along_3=normalize(vec3f(_e3281.z,0f,-(_e3284.x)));
let _e3290=n_5;
let _e3291=along_3;
let _e3292=seed;
let _e3304=seed;
gn=normalize(((_e3290+((_e3291*(_e3292.x-0.5f))*0.05f))+((vec3f(0f,1f,0f)*(_e3304.z-0.5f))*0.03f)));
let _e3314=v_10;
let _e3315=gn;
r_5=reflect(_e3314,_e3315);
let _e3321=v_10;
let _e3323=gn;
fr=(0.04f+(0.96f*pow((1f-clamp(dot(-(_e3321),_e3323),0f,1f)),5f)));
let _e3334=r_5;
let _e3336=haze_9;
let _e3337=environment(_e3334,0.04f,_e3336);
reflection_3=(_e3337*vec3f(0.55f,0.66f,0.7f));
let _e3344=reflection_3;
let _e3345=global.glow;
let _e3346=lit_4;
let _e3348=r_5;
let _e3349=global.light;
reflection_3=(_e3344+(((_e3345*_e3346)*pow(max(dot(_e3348,_e3349),0f),600f))*6f));
let _e3360=seed;
let _e3362=seed;
blind=(1f-((_e3360.y*_e3362.y)*0.9f));
let _e3375=seed;
let _e3380=global.fill;
let _e3385=f_1;
room=((vec3f(0.028f,0.032f,0.036f)*(0.6f+(0.8f*_e3375.w)))+((_e3380*0.05f)*smoothstep(0.7f,1f,_e3385.y)));
let _e3391=room;
let _e3396=global.fill;
let _e3403=blind;
let _e3404=blind;
let _e3405=aa_6;
let _e3408=f_1;
let _e3412=seed;
room=mix(_e3391,(vec3f(0.36f,0.35f,0.33f)*((_e3396*0.7f)+vec3(0.25f))),vec3((smoothstep(_e3403,(_e3404+_e3405.y),_e3408.y)*step(0.35f,_e3412.x))));
let _e3419=seed;
enabled=step(0.52f,_e3419.y);
let _e3423=room;
let _e3430=seed;
let _e3435=global.twilight;
let _e3436=enabled;
room=mix(_e3423,(vec3f(1f,0.78f,0.48f)*(0.6f+(0.5f*_e3430.w))),vec3(((_e3435*_e3436)*0.85f)));
let _e3442=room;
let _e3443=reflection_3;
let _e3445=fr;
glass=mix(_e3442,_e3443,vec3(clamp((0.18f+(_e3445*1.3f)),0f,1f)));
let _e3455=c_8;
let _e3463=global.fill;
frame_1=(((_e3455*1.35f)+vec3f(0.03f,0.032f,0.035f))+(_e3463*0.04f));
let _e3468=frame_1;
let _e3469=frame_1;
let _e3472=reflection_3;
let _e3480=f_1;
let _e3486=f_1;
frame_1=mix(_e3468,mix((_e3469*0.55f),(_e3472*0.35f),vec3(0.5f)),vec3((smoothstep(0.06f,0.1f,_e3480.y)*(1f-smoothstep(0.18f,0.22f,_e3486.y)))));
let _e3493=frame_1;
let _e3494=glass;
let _e3495=pane;
c_8=mix(_e3493,_e3494,vec3(_e3495));
}
}
let _e3498=kind_1;
if(_e3498==12i){
{
let _e3501=v_10;
let _e3502=n_5;
r_6=reflect(_e3501,_e3502);
let _e3509=r_6;
let _e3511=haze_9;
let _e3512=environment(_e3509,0.19f,_e3511);
let _e3515=fresnel_1;
glass_1=mix(vec3f(0.047f,0.098f,0.152f),_e3512,vec3((0.49f+(0.45f*_e3515))));
let _e3521=glass_1;
let _e3526=global.twilight;
let _e3529=fresnel_1;
c_8=mix(_e3521,vec3f(1.16f,0.726f,0.281f),vec3((_e3526*(0.81f-(0.31f*_e3529)))));
}
}
let _e3535=kind_1;
if(_e3535==58i){
{
let _e3538=uv_1;
grid=(_e3538*219f);
let _e3542=grid;
let _e3544=fwidth(_e3542.x);
let _e3545=grid;
let _e3547=fwidth(_e3545.y);
width_1=max(_e3544,_e3547);
let _e3551=grid;
let _e3554=grid;
let _e3556=floor(_e3554.y);
grid.x=(_e3551.x+(0.5f*(_e3556-(floor((_e3556/2f))*2f))));
let _e3568=width_1;
let _e3571=grid;
hole=(1f-smoothstep(0.13f,(0.29f+(0.38f*_e3568)),length((fract(_e3571)-vec2(0.5f)))));
let _e3583=width_1;
let _e3588=n_5;
blend=((1f-smoothstep(0.42f,1.06f,_e3583))*smoothstep(0.5f,0.74f,_e3588.y));
let _e3593=c_8;
let _e3594=global.fill;
let _e3597=fresnel_1;
let _e3603=global.glow;
let _e3605=lit_4;
let _e3607=spec;
let _e3614=hole;
let _e3616=blend;
let _e3620=cavity();
c_8=((((_e3593+(_e3594*(0.051f+(0.089f*_e3597))))+(((0.14f*_e3603)*_e3605)*pow(_e3607,14f)))*(1f-((0.83f*_e3614)*_e3616)))*_e3620);
}
}
else{
let _e3622=kind_1;
let _e3625=kind_1;
if((_e3622==56i)||(_e3625==57i)){
{
let _e3629=uv_1;
let _e3631=fwidth(_e3629.x);
pitch=_e3631;
let _e3633=uv_1;
ridge=abs((fract(_e3633.x)-0.5f));
let _e3644=pitch;
let _e3647=ridge;
seam_1=(1f-smoothstep(0.018f,(0.07f+(0.5f*_e3644)),_e3647));
let _e3654=pitch;
contrast=(1f-smoothstep(0.18f,0.85f,_e3654));
let _e3658=c_8;
let _e3659=global.fill;
let _e3661=fresnel_1;
let _e3664=n_5;
let _e3672=global.glow;
let _e3674=lit_4;
let _e3676=spec;
c_8=(_e3658+((_e3659*((0.086f*_e3661)+(0.038f*max(_e3664.y,0f))))+(((0.084f*_e3672)*_e3674)*pow(_e3676,14f))));
let _e3682=c_8;
let _e3684=contrast;
let _e3687=uv_1;
let _e3693=seam_1;
c_8=(_e3682*(1f+(_e3684*((0.08f*cos((6.2831855f*_e3687.x)))-(0.32f*_e3693)))));
let _e3699=c_8;
let _e3700=cavity();
c_8=(_e3699*_e3700);
}
}
else{
let _e3702=kind_1;
let _e3705=kind_1;
let _e3709=kind_1;
let _e3712=kind_1;
if(((_e3702==8i)||(_e3705==36i))||((_e3709>=42i)&&(_e3712<=47i))){
{
let _e3717=kind_1;
if(_e3717==45i){
{
let _e3720=uv_1;
let _e3724=localPos_1;
tread=((_e3720.y*141f)+(abs(_e3724.x)*520f));
let _e3731=actors[actorSlot()].flutter;
let _e3735=tread;
let _e3736=fwidth(_e3735);
motion=max(_e3731.x,smoothstep(0.8f,3.14f,_e3736));
let _e3740=c_8;
let _e3741=global.fill;
let _e3745=motion;
let _e3748=tread;
let _e3753=fresnel_1;
c_8=(_e3740+(_e3741*((0.052f+((0.036f*(1f-_e3745))*cos(_e3748)))+(0.062f*_e3753))));
let _e3758=c_8;
let _e3760=global.roadFilm;
let _e3763=global.glow;
let _e3765=lit_4;
let _e3767=spec;
c_8=(_e3758+((((0.21f*_e3760.x)*_e3763)*_e3765)*pow(_e3767,22f)));
}
}
else{
{
let _e3772=c_8;
let _e3773=n_5;
let _e3774=v_10;
let _e3775=facing_7;
let _e3776=lit_4;
let _e3777=haze_9;
let _e3778=lacquer(_e3772,_e3773,_e3774,_e3775,_e3776,_e3777);
c_8=_e3778;
let _e3779=kind_1;
let _e3782=kind_1;
if((_e3779==43i)||(_e3782==44i)){
{
let _e3788=uv_1;
let _e3790=actors[actorSlot()].flutter;
moving=smoothstep(0.03f,0.25f,(_e3788.x*_e3790.x));
let _e3795=c_8;
let _e3796=global.fill;
let _e3797=kind_1;
if(_e3797==43i){
local_36=0.46f;
}
else{
local_36=0.29f;
}
let _e3803=local_36;
let _e3805=moving;
let _e3806=kind_1;
if(_e3806==43i){
local_37=0.94f;
}
else{
local_37=0.48f;
}
let _e3812=local_37;
c_8=mix(_e3795,(_e3796*_e3803),vec3((_e3805*_e3812)));
}
}
let _e3816=kind_1;
let _e3819=kind_1;
let _e3823=tint_1;
let _e3828=tint_1;
if((((_e3816==8i)||(_e3819==44i))&&(_e3823.x>0.96f))&&(_e3828.y<0.04f)){
let _e3833=c_8;
c_8=(_e3833+vec3f(0.75f,0.062f,0.01f));
}
}
}
let _e3839=c_8;
let _e3840=cavity();
c_8=(_e3839*_e3840);
}
}
else{
let _e3842=kind_1;
if(_e3842==64i){
{
let _e3845=uv_1;
let _e3848=uv_1;
let _e3854=uv_1;
let _e3858=uv_1;
wisp=(((_e3845.x+(0.14f*_e3848.y))+(0.003f*sin(((106f*_e3854.x)+(41f*_e3858.y)))))*1690f);
let _e3871=wisp;
let _e3872=fwidth(_e3871);
detail_1=(1f-smoothstep(0.57f,3.73f,_e3872));
let _e3876=c_8;
let _e3879=detail_1;
let _e3881=wisp;
let _e3885=wisp;
c_8=(_e3876*(0.88f+((0.19f*_e3879)*(sin(_e3881)+(0.52f*sin((0.617f*_e3885)))))));
let _e3893=c_8;
let _e3895=global.glow;
let _e3897=lit_4;
let _e3899=spec;
let _e3904=global.fill;
let _e3906=fresnel_1;
c_8=(_e3893+((((0.037f*_e3895)*_e3897)*pow(_e3899,11f))+((0.055f*_e3904)*_e3906)));
let _e3910=c_8;
let _e3911=cavity();
c_8=(_e3910*_e3911);
}
}
else{
let _e3913=kind_1;
let _e3916=kind_1;
let _e3920=kind_1;
let _e3924=kind_1;
if((((_e3913==14i)||(_e3916==15i))||(_e3920==17i))||(_e3924==33i)){
{
let _e3928=lit_4;
let _e3931=sun_2;
edge_5=(_e3928*(0.42f+(0.76f*_e3931)));
let _e3936=c_8;
let _e3937=fresnel_1;
let _e3939=global.fill;
let _e3942=edge_5;
let _e3944=global.glow;
c_8=(_e3936+(_e3937*((0.098f*_e3939)+((0.184f*_e3942)*_e3944))));
let _e3949=kind_1;
if(_e3949==15i){
{
let _e3952=c_8;
let _e3958=facing_7;
let _e3961=sun_2;
let _e3963=lit_4;
c_8=(_e3952+(((vec3f(0.124f,0.05f,0.036f)*(1f-_e3958))*_e3961)*_e3963));
let _e3966=c_8;
let _e3967=global.glow;
let _e3968=lit_4;
let _e3972=global.weather;
let _e3977=spec;
c_8=(_e3966+(((_e3967*_e3968)*(0.029f+(0.058f*_e3972.x)))*pow(_e3977,17f)));
}
}
else{
{
let _e3982=c_8;
let _e3983=kind_1;
if(_e3983==14i){
local_38=0.028f;
}
else{
local_38=0.052f;
}
let _e3989=local_38;
let _e3990=global.glow;
let _e3992=lit_4;
let _e3994=spec;
c_8=(_e3982+(((_e3989*_e3990)*_e3992)*pow(_e3994,9f)));
let _e3999=kind_1;
if(_e3999==17i){
{
let _e4002=uv_1;
let _e4006=uv_1;
fibre=((_e4002.x*1160f)+(_e4006.y*94f));
let _e4015=fibre;
let _e4016=fwidth(_e4015);
weave=(1f-smoothstep(0.46f,2.73f,_e4016));
let _e4020=uv_1;
let _e4023=uv_1;
let _e4030=uv_1;
let _e4034=uv_1;
let _e4042=actors[actorSlot()].flutter;
crease=(((_e4020.y-(0.32f*abs(_e4023.x)))+(0.013f*sin(((28f*_e4030.x)+(13f*_e4034.y)))))+(0.0026f*_e4042.z));
let _e4047=uv_1;
let _e4057=uv_1;
tension=(exp((-(abs((_e4047.y-0.042f)))*25f))+(0.76f*exp((-(abs((_e4057.y-0.23f)))*26f))));
let _e4069=tension;
let _e4074=uv_1;
tension=(_e4069*(0.34f+(0.66f*smoothstep(0.026f,0.11f,abs(_e4074.x)))));
let _e4081=crease;
let _e4086=crease;
fold=(sin((_e4081*183f))+(0.63f*sin(((_e4086*339f)+0.82f))));
let _e4098=crease;
let _e4099=fwidth(_e4098);
filtered=(1f-smoothstep(0.003f,0.011f,_e4099));
let _e4103=c_8;
let _e4106=weave;
let _e4108=fibre;
let _e4113=fold;
let _e4115=tension;
let _e4119=actors[actorSlot()].flutter;
let _e4124=filtered;
c_8=(_e4103*((0.987f+((0.039f*_e4106)*cos(_e4108)))+((((0.094f*_e4113)*_e4115)*(1f-(0.32f*_e4119.z)))*_e4124)));
let _e4128=c_8;
let _e4129=global.fill;
let _e4132=fresnel_1;
let _e4138=weave;
let _e4140=fibre;
c_8=(_e4128+(((_e4129*0.036f)*pow(_e4132,0.62f))*(0.68f+((0.32f*_e4138)*cos(_e4140)))));
let _e4146=c_8;
let _e4148=global.weather;
c_8=(_e4146*(1f-(_e4148.x*0.092f)));
}
}
}
}
let _e4154=c_8;
let _e4155=cavity();
c_8=(_e4154*_e4155);
}
}
}
}
}
}
}
}
}
}
}
}
}
let _e4157=kind_1;
let _e4160=kind_1;
let _e4164=uv_1;
let _e4169=point_1;
if((((_e4157==3i)||(_e4160==4i))&&(_e4164.x<0f))&&(_e4169.y>150f)){
{
let _e4174=point_1;
let _e4176=global.vent;
offset=(_e4174.xz-_e4176.xz);
let _e4180=offset;
r_7=length(_e4180);
let _e4183=r_7;
if(_e4183<900f){
{
let _e4186=r_7;
phase=((_e4186-280f)*0.012f);
let _e4194=phase;
let _e4199=phase;
bend=((0.16f+(0.043f*sin(_e4194)))+(0.024f*sin((_e4199*2.7f))));
let _e4206=offset;
let _e4208=offset;
let _e4213=bend;
angle=(atan2(_e4206.y,(_e4208.x+0.00001f))-_e4213);
let _e4216=angle;
let _e4226=r_7;
across_2=(((fract(((_e4216*1.2732395f)+0.5f))-0.5f)*0.7853982f)*_e4226);
let _e4230=offset;
let _e4232=noise2_((0.004f*_e4230));
rock_1=_e4232;
let _e4234=across_2;
let _e4236=rock_1;
channel=abs((_e4234+(16f*(_e4236-0.5f))));
let _e4245=rock_1;
let _e4251=r_7;
width_2=((9f+(17f*_e4245))*(1f-smoothstep(300f,825f,_e4251)));
let _e4257=width_2;
let _e4260=width_2;
let _e4263=channel;
hot=(1f-smoothstep((_e4257*0.46f),(_e4260+1f),_e4263));
let _e4267=channel;
let _e4271=phase;
let _e4274=rock_1;
split=abs(((_e4267-24f)-(14f*sin(((_e4271*1.73f)+_e4274)))));
let _e4281=hot;
let _e4285=split;
let _e4290=rock_1;
hot=max(_e4281,((1f-smoothstep(0f,5f,_e4285))*smoothstep(0.32f,0.61f,_e4290)));
let _e4295=width_2;
let _e4296=width_2;
let _e4301=channel;
margin=(1f-smoothstep(_e4295,((_e4296*2.7f)+12f),_e4301));
let _e4308=r_7;
let _e4310=rock_1;
rim_2=(1f-smoothstep(257f,368f,(_e4308+(32f*_e4310))));
let _e4316=r_7;
let _e4319=global.time;
let _e4323=across_2;
let _e4326=rock_1;
let _e4331=noise2_(vec2f(((_e4316*0.005f)-(_e4319*0.014f)),((_e4323*0.012f)+(_e4326*0.06f))));
vein=_e4331;
let _e4335=vein;
let _e4338=rock_1;
core=smoothstep(0.29f,0.68f,((_e4335*0.79f)+(_e4338*0.21f)));
let _e4344=rim_2;
let _e4345=hot;
let _e4350=r_7;
heat_1=(max(_e4344,_e4345)*(1f-smoothstep(700f,842f,_e4350)));
let _e4355=c_8;
let _e4364=point_1;
c_8=(_e4355*mix(vec3(1f),vec3f(0.77f,0.54f,0.47f),vec3(smoothstep(190f,595f,_e4364.y))));
let _e4370=c_8;
let _e4375=margin;
let _e4377=rim_2;
let _e4384=r_7;
c_8=(_e4370+((vec3f(0.45f,0.076f,0.009f)*(_e4375+(0.55f*_e4377)))*(1f-smoothstep(480f,864f,_e4384))));
let _e4389=c_8;
let _e4398=core;
let _e4401=heat_1;
let _e4404=core;
c_8=mix(_e4389,(vec3f(1.35f,0.12f,0.01f)+(vec3f(0.8f,0.64f,0.095f)*_e4398)),vec3((_e4401*(0.48f+(0.52f*_e4404)))));
}
}
}
}
let _e4410=global.lavaLight;
let _e4414=kind_1;
let _e4418=d_8;
if(((_e4410.x>0f)&&(_e4414!=68i))&&(_e4418<138f)){
{
let _e4425=d_8;
spread_2=(1f-smoothstep(18f,138f,_e4425));
let _e4429=point_1;
let _e4431=global.headlamp;
delta_1=(_e4429.xz-_e4431.xy);
let _e4435=delta_1;
let _e4436=global.headlamp;
let _e4439=global.headlamp;
let _e4443=global.lavaLight;
side_1=(dot(_e4435,vec2f(-(_e4436.w),_e4439.z))*_e4443.y);
let _e4450=side_1;
let _e4454=side_1;
let _e4457=global.tube;
facing_8=mix(smoothstep(-4f,6f,_e4450),smoothstep(0f,7f,abs(_e4454)),_e4457);
let _e4460=global.lavaLight;
let _e4462=spread_2;
let _e4466=facing_8;
warm=((_e4460.x*_e4462)*(0.34f+(0.66f*_e4466)));
let _e4471=c_8;
let _e4476=warm;
let _e4481=global.time;
let _e4483=point_1;
c_8=(_e4471+((vec3f(0.25f,0.061f,0.009f)*_e4476)*(0.76f+(0.24f*sin(((0.73f*_e4481)+_e4483.y))))));
let _e4491=d_8;
let _e4494=facing_8;
if((_e4491>5f)&&(_e4494>0.36f)){
{
let _e4498=point_1;
let _e4505=global.time;
let _e4509=noise2_(((_e4498.xz*0.014f)+vec2f(0f,(-0.013f*_e4505))));
veil_1=_e4509;
let _e4511=c_8;
let _e4516=warm;
let _e4520=veil_1;
let _e4525=d_8;
c_8=(_e4511+(((vec3f(0.183f,0.1f,0.053f)*_e4516)*smoothstep(0.35f,0.72f,_e4520))*smoothstep(5f,35f,_e4525)));
}
}
}
}
let _e4529=global.tube;
let _e4532=kind_1;
let _e4536=kind_1;
if(((_e4529>0f)&&(_e4532!=67i))&&(_e4536!=68i)){
{
let _e4540=global.tube;
let _e4544=d_8;
lit_5=(_e4540*(1f-smoothstep(54f,225f,_e4544)));
let _e4549=c_8;
let _e4550=c_8;
let _e4561=lit_5;
c_8=mix(_e4549,((_e4550*vec3f(0.93f,0.72f,0.68f))+vec3f(0.047f,0.019f,0.011f)),vec3(_e4561));
}
}
let _e4567=point_1;
let _e4577=global.twilight;
let _e4581=global.weather;
air_1=(((0.000118f+(0.000226f*exp((-(max(0f,_e4567.y))/462f))))+(0.000075f*_e4577))+(0.0026f*_e4581.y));
let _e4588=point_1;
let _e4590=global.eye;
valleyMist=clamp((0.65f-(0.0011f*(_e4588.y-_e4590.y))),0f,1f);
let _e4600=d_8;
let _e4602=air_1;
let _e4604=global.front;
let _e4606=valleyMist;
fog=(1f-exp((-(_e4600)*(_e4602+((0.00023f*_e4604)*_e4606)))));
let _e4613=global.stormBank;
let _e4617=d_8;
if((_e4613.w>0.01f)&&(_e4617>180f)){
{
let _e4621=point_1;
let _e4623=global.eye;
let _e4626=global.stormBank;
let _e4629=global.stormBank;
into=(dot((_e4621.xz-_e4623.xz),_e4626.xy)-_e4629.z);
let _e4636=into;
let _e4638=global.stormBank;
veil_2=(smoothstep(-170f,720f,_e4636)*_e4638.w);
let _e4642=fog;
let _e4643=veil_2;
let _e4645=fog;
fog=(_e4642+((_e4643*(1f-_e4645))*0.75f));
let _e4651=haze_9;
let _e4652=haze_9;
let _e4658=veil_2;
haze_9=mix(_e4651,(_e4652*vec3f(0.61f,0.68f,0.77f)),vec3(_e4658));
}
}
let _e4661=fog;
let _e4665=d_8;
let _e4669=global.tube;
fog=mix(_e4661,(1f-exp((-0.007f*_e4665))),_e4669);
let _e4671=haze_9;
let _e4676=global.tube;
haze_9=mix(_e4671,vec3f(0.094f,0.057f,0.062f),vec3(_e4676));
let _e4679=c_8;
let _e4680=haze_9;
let _e4681=fog;
c_8=mix(_e4679,_e4680,vec3(clamp(_e4681,0f,0.946f)));
let _e4687=global.eye;
let _e4691=point_1;
let _e4696=d_8;
let _e4700=global.detailLevel;
if((((_e4687.y>1190f)&&(_e4691.y<1250f))&&(_e4696>210f))&&(_e4700>0.5f)){
{
let _e4704=global.eye;
let _e4709=global.eye;
let _e4711=point_1;
h_4=clamp(((_e4704.y-1110f)/max(1f,(_e4709.y-_e4711.y))),0f,1f);
let _e4720=global.eye;
let _e4722=point_1;
let _e4724=h_4;
let _e4729=global.time;
q_10=((mix(_e4720.xz,_e4722.xz,vec2(_e4724))*0.00036f)+(_e4729*vec2f(0.00019f,0.0001f)));
let _e4736=q_10;
let _e4737=noise2_(_e4736);
let _e4741=q_10;
let _e4744=noise2_((_e4741*3.1f));
let _e4748=q_10;
let _e4751=noise2_((_e4748*9.2f));
top=(((_e4737*0.65f)+(0.23f*_e4744))+(0.12f*_e4751));
let _e4757=top;
let _e4759=global.front;
let _e4765=global.eye;
density_2=(smoothstep(0.28f,0.62f,(_e4757+(0.17f*_e4759)))*smoothstep(1190f,1510f,_e4765.y));
let _e4770=haze_9;
let _e4771=global.fill;
let _e4774=global.glow;
let _e4778=top;
cap_1=mix(_e4770,((_e4771*0.88f)+(_e4774*0.44f)),vec3(_e4778));
let _e4782=c_8;
let _e4783=cap_1;
let _e4784=density_2;
let _e4788=point_1;
let _e4795=d_8;
c_8=mix(_e4782,_e4783,vec3(((_e4784*(1f-smoothstep(890f,1250f,_e4788.y)))*smoothstep(210f,510f,_e4795))));
}
}
let _e4800=c_8;
let _e4801=global.glow;
let _e4803=sun_2;
let _e4808=sun_2;
let _e4816=d_8;
c_8=(_e4800+((_e4801*((0.093f*pow(_e4803,15f))+(0.308f*pow(_e4808,180f))))*smoothstep(2f,140f,_e4816)));
let _e4820=marine;
if(_e4820>0f){
let _e4823=c_8;
let _e4824=v_10;
let _e4825=sun_2;
let _e4826=haze_9;
let _e4827=skyColour(_e4824,_e4825,_e4826);
let _e4828=marine;
c_8=mix(_e4823,_e4827,vec3(_e4828));
}
let _e4831=c_8;
let _e4832=v_10;
let _e4833=d_8;
let _e4834=plume(_e4831,_e4832,_e4833);
let _e4835=film(_e4834);
let _e4836=actorFade();
pixel=vec4f(_e4835.x,_e4835.y,_e4835.z,_e4836);
return;
}
@fragment fn main(@location(0)point:vec3f,@location(1)N:vec3f,@location(2)tint:vec3f,@location(3)localPos:vec3f,@location(4)uv:vec2f,@location(5)@interpolate(flat)kind:i32,@location(6)@interpolate(flat)actorVarying:u32)->FragmentOutput{
point_1=point;
N_1=N;
tint_1=tint;
localPos_1=localPos;
uv_1=uv;
kind_1=kind;
actorVarying_1=actorVarying;
main_1();
let _e203=pixel;
return FragmentOutput(_e203);
}
`,depthVertex:`diagnostic(off,derivative_uniformity);
struct Scene{
tyrePlane:array<vec4f,66>,guidePanel:vec2f,guideAngles:vec4f,eye:vec3f,forward:vec3f,right:vec3f,up:vec3f,light:vec3f,downwind:vec2f,weather:vec4f,time:f32,transport:f32,season:f32,spraySpeed:f32,breath:vec3f,castShadow:i32,lens:vec2f,windTravel:vec2f,ranges:vec4f,sky:vec3f,horizon:vec3f,fill:vec3f,beam:vec3f,glow:vec3f,anchor:vec3f,sunView:mat3x3f,shadows:i32,twilight:f32,front:f32,detailLevel:f32,shelter:f32,seaAir:f32,snowRise:f32,roadFilm:vec3f,boreAxis:vec3f,vent:vec3f,tube:f32,lavaLight:vec2f,bore:vec4f,cloudTravel:vec2f,stormBank:vec4f,headlamp:vec4f,hdr:i32,}
struct VertexOutput{
@location(0)uv:vec2f,@location(1)@interpolate(flat)leaf:i32,@builtin(position)gl_Position:vec4f,}
@group(1)@binding(0)var<uniform>global:Scene;
var<private>p_1:vec3f;
var<private>n_1:vec3f;
var<private>st_1:vec3f;
var<private>uv:vec2f;
var<private>leaf:i32;
var<private>gl_Position:vec4f;
fn body(){
var kind:i32;
var local:i32;
var q:vec3f;
let _e91=st_1;
kind=i32((_e91.z+0.5f));
let _e97=kind;
if(_e97==6i){
local=1i;
}
else{
local=0i;
}
let _e103=local;
leaf=_e103;
let _e104=st_1;
uv=_e104.xy;
let _e106=global.sunView;
let _e107=p_1;
let _e108=global.anchor;
q=(_e106*(_e107-_e108));
let _e112=leaf;
if(_e112==1i){
let _e116=q;
let _e118=n_1;
q.x=(_e116.x+(_e118.x/64f));
}
let _e123=kind;
let _e126=kind;
let _e130=kind;
let _e134=kind;
let _e138=kind;
let _e142=kind;
let _e146=kind;
let _e150=kind;
let _e154=kind;
let _e158=kind;
let _e162=kind;
let _e166=kind;
let _e170=kind;
let _e174=kind;
let _e178=kind;
let _e181=kind;
if(((((((((((((((_e123==29i)||(_e126==30i))||(_e130==32i))||(_e134==5i))||(_e138==9i))||(_e142==13i))||(_e146==16i))||(_e150==20i))||(_e154==39i))||(_e158==25i))||(_e162==26i))||(_e166==62i))||(_e170==65i))||(_e174==70i))||((_e178>=48i)&&(_e181<=51i))){
q.z=2f;
}
let _e189=q;
gl_Position=vec4f(_e189.x,_e189.y,_e189.z,1f);
return;
}
fn main_1(){
body();
let _e93=gl_Position;
let _e95=gl_Position;
gl_Position.z=((_e93.z+_e95.w)*0.5f);
let _e101=gl_Position;
gl_Position.y= -(_e101.y);
return;
}
@vertex fn main(@location(0)p:vec3f,@location(1)n:vec3f,@location(3)st:vec3f)->VertexOutput{
p_1=p;
n_1=n;
st_1=st;
main_1();
let _e103=uv;
let _e105=leaf;
let _e107=gl_Position;
return VertexOutput(_e103,_e105,_e107);
}
`,depthFragment:`diagnostic(off,derivative_uniformity);
struct Scene{
tyrePlane:array<vec4f,66>,guidePanel:vec2f,guideAngles:vec4f,eye:vec3f,forward:vec3f,right:vec3f,up:vec3f,light:vec3f,downwind:vec2f,weather:vec4f,time:f32,transport:f32,season:f32,spraySpeed:f32,breath:vec3f,castShadow:i32,lens:vec2f,windTravel:vec2f,ranges:vec4f,sky:vec3f,horizon:vec3f,fill:vec3f,beam:vec3f,glow:vec3f,anchor:vec3f,sunView:mat3x3f,shadows:i32,twilight:f32,front:f32,detailLevel:f32,shelter:f32,seaAir:f32,snowRise:f32,roadFilm:vec3f,boreAxis:vec3f,vent:vec3f,tube:f32,lavaLight:vec2f,bore:vec4f,cloudTravel:vec2f,stormBank:vec4f,headlamp:vec4f,hdr:i32,}
@group(1)@binding(0)var<uniform>global:Scene;
@group(0)@binding(0)var forest_t:texture_2d<f32>;
@group(0)@binding(1)var forest_s:sampler;
var<private>uv_1:vec2f;
var<private>leaf_1:i32;
fn main_1(){
let _e90=leaf_1;
let _e93=uv_1;
let _e94=textureSample(forest_t,forest_s,_e93);
if((_e90==1i)&&(_e94.w<0.45f)){
discard;
}
else{
return;
}
}
@fragment fn main(@location(0)uv:vec2f,@location(1)@interpolate(flat)leaf:i32){
uv_1=uv;
leaf_1=leaf;
main_1();
return;
}
`},post={occlusion:{code:`diagnostic(off,derivative_uniformity);
struct Post{
lens:vec2f,radius:f32,}
struct FragmentOutput{
@location(0)pixel:vec4f,}
@group(1)@binding(0)var<uniform>global:Post;
@group(0)@binding(0)var depth_t:texture_2d<f32>;
@group(0)@binding(1)var depth_s:sampler;
var<private>uv_1:vec2f;
var<private>pixel:vec4f;
var<private>gl_FragCoord_1:vec4f;
fn viewZ(t:vec2f)->f32{
var t_1:vec2f;
var n:f32;
t_1=t;
let _e10=t_1;
let _e11=textureSample(depth_t,depth_s,_e10);
n=((_e11.x*2f)-1f);
let _e20=n;
return(0.26f/max((1.000009f-_e20),0.000001f));
}
fn viewPoint(t_2:vec2f)->vec3f{
var t_3:vec2f;
var z:f32;
var n_1:vec2f;
t_3=t_2;
let _e10=t_3;
let _e11=viewZ(_e10);
z=_e11;
let _e13=t_3;
n_1=((_e13*2f)-vec2(1f));
let _e20=n_1;
let _e22=global.lens;
let _e25=z;
let _e27=n_1;
let _e29=global.lens;
let _e32=z;
let _e34=z;
return vec3f(((_e20.x/_e22.x)*_e25),((_e27.y/_e29.y)*_e32),_e34);
}
fn main_1(){
var raw:f32;
var p:vec3f;
var texel:vec2f;
var dx:vec3f;
var dx2_:vec3f;
var dy:vec3f;
var dy2_:vec3f;
var local:vec3f;
var local_1:vec3f;
var n_2:vec3f;
var screen:f32;
var spin:f32;
var sum:f32=0f;
var i:i32=0i;
var a:f32;
var ang:f32;
var t_4:vec2f;
var v:vec3f;
var vv:f32;
var vn:f32;
var ao:f32;
let _e8=uv_1;
let _e9=textureSample(depth_t,depth_s,_e8);
raw=_e9.x;
let _e12=raw;
if(_e12>0.99999f){
{
pixel=vec4(1f);
return;
}
}
let _e17=uv_1;
let _e18=viewPoint(_e17);
p=_e18;
let _e22=textureDimensions(depth_t,0i);
texel=(vec2(1f)/vec2f(vec2i(_e22)));
let _e28=uv_1;
let _e29=texel;
let _e34=viewPoint((_e28+vec2f(_e29.x,0f)));
let _e35=p;
dx=(_e34-_e35);
let _e38=p;
let _e39=uv_1;
let _e40=texel;
let _e45=viewPoint((_e39-vec2f(_e40.x,0f)));
dx2_=(_e38-_e45);
let _e48=uv_1;
let _e50=texel;
let _e54=viewPoint((_e48+vec2f(0f,_e50.y)));
let _e55=p;
dy=(_e54-_e55);
let _e58=p;
let _e59=uv_1;
let _e61=texel;
let _e65=viewPoint((_e59-vec2f(0f,_e61.y)));
dy2_=(_e58-_e65);
let _e68=dx;
let _e71=dx2_;
if(abs(_e68.z)<abs(_e71.z)){
let _e75=dx;
local=_e75;
}
else{
let _e76=dx2_;
local=_e76;
}
let _e78=local;
let _e79=dy;
let _e82=dy2_;
if(abs(_e79.z)<abs(_e82.z)){
let _e86=dy;
local_1=_e86;
}
else{
let _e87=dy2_;
local_1=_e87;
}
let _e89=local_1;
n_2=normalize(cross(_e78,_e89));
let _e93=global.radius;
let _e94=global.lens;
let _e99=p;
screen=(((_e93*_e94.y)*0.5f)/_e99.z);
let _e103=screen;
let _e105=texel;
if(_e103<(1.5f*_e105.y)){
{
pixel=vec4(1f);
return;
}
}
let _e113=gl_FragCoord_1;
spin=(fract((52.982918f*fract(dot(_e113.xy,vec2f(0.06711056f,0.00583715f)))))*6.2831855f);
loop{
let _e129=i;
if!((_e129<12i)){
break;
}
{
let _e136=i;
a=((f32(_e136)+0.5f)/12f);
let _e143=a;
let _e148=spin;
ang=(((_e143*6.2831855f)*3f)+_e148);
let _e151=uv_1;
let _e152=ang;
let _e154=ang;
let _e157=a;
let _e159=screen;
let _e161=global.lens;
let _e163=global.lens;
t_4=(_e151+((((vec2f(cos(_e152),sin(_e154))*_e157)*_e159)*vec2f((_e161.x/_e163.y),1f))*vec2f(1f,1f)));
let _e175=t_4;
let _e176=viewPoint(_e175);
let _e177=p;
v=(_e176-_e177);
let _e180=v;
let _e181=v;
vv=dot(_e180,_e181);
let _e184=v;
let _e185=n_2;
vn=dot(_e184,_e185);
let _e188=sum;
let _e190=vn;
let _e192=p;
let _e197=vv;
let _e198=global.radius;
let _e199=global.radius;
let _e205=vv;
sum=(_e188+((max(0f,(_e190-(0.012f*_e192.z)))*step(_e197,((_e198*_e199)*4f)))/(_e205+0.01f)));
}
continuing{
let _e133=i;
i=(_e133+1i);
}
}
let _e212=sum;
let _e215=global.radius;
let _e217=global.radius;
ao=max(0f,(1f-((((_e212*2f)*_e215)*_e217)/12f)));
let _e224=ao;
let _e228=p;
ao=mix(_e224,1f,smoothstep(45f,90f,_e228.z));
let _e232=ao;
pixel=vec4f(_e232,0f,0f,1f);
return;
}
@fragment fn main(@location(0)uv:vec2f,@builtin(position)gl_FragCoord:vec4f)->FragmentOutput{
uv_1=uv;
gl_FragCoord_1=gl_FragCoord;
main_1();
let _e17=pixel;
return FragmentOutput(_e17);
}
`,textures:["depth"],uniforms:{name:"Post",fields:[{name:"lens",type:"vec2",len:0,sampler:!1,offset:0},{name:"radius",type:"float",len:0,sampler:!1,offset:8}],size:16}},prefilter:{code:`diagnostic(off,derivative_uniformity);
struct Post{
threshold:f32,}
struct FragmentOutput{
@location(0)pixel:vec4f,}
@group(1)@binding(0)var<uniform>global:Post;
@group(0)@binding(0)var colour_t:texture_2d<f32>;
@group(0)@binding(1)var colour_s:sampler;
var<private>uv_1:vec2f;
var<private>pixel:vec4f;
fn main_1(){
var t:vec2f;
var c:vec3f=vec3(0f);
var i:i32=0i;
var o:vec2f;
var peak:f32;
var knee:f32=0.6f;
var soft:f32;
let _e8=textureDimensions(colour_t,0i);
t=(vec2(1f)/vec2f(vec2i(_e8)));
loop{
let _e19=i;
if!((_e19<4i)){
break;
}
{
let _e26=i;
let _e29=i;
o=((vec2f(f32((_e26&1i)),f32((_e29>>1u)))*2f)-vec2(1f));
let _e42=c;
let _e43=uv_1;
let _e44=o;
let _e45=t;
let _e48=textureSample(colour_t,colour_s,(_e43+(_e44*_e45)));
c=(_e42+pow(max(_e48.xyz,vec3(0f)),vec3(2.2f)));
}
continuing{
let _e23=i;
i=(_e23+1i);
}
}
let _e57=c;
c=(_e57*0.25f);
let _e60=c;
let _e62=c;
let _e64=c;
peak=max(_e60.x,max(_e62.y,_e64.z));
let _e71=peak;
let _e72=global.threshold;
let _e74=knee;
let _e78=knee;
soft=clamp(((_e71-_e72)+_e74),0f,(2f*_e78));
let _e82=soft;
let _e83=soft;
let _e86=knee;
soft=((_e82*_e83)/((4f*_e86)+0.0001f));
let _e91=c;
let _e92=soft;
let _e93=peak;
let _e94=global.threshold;
let _e97=peak;
c=(_e91*(max(_e92,(_e93-_e94))/max(_e97,0.0001f)));
let _e102=c;
let _e105=min(_e102,vec3(64f));
pixel=vec4f(_e105.x,_e105.y,_e105.z,1f);
return;
}
@fragment fn main(@location(0)uv:vec2f)->FragmentOutput{
uv_1=uv;
main_1();
let _e13=pixel;
return FragmentOutput(_e13);
}
`,textures:["colour"],uniforms:{name:"Post",fields:[{name:"threshold",type:"float",len:0,sampler:!1,offset:0}],size:16}},down:{code:`diagnostic(off,derivative_uniformity);
struct FragmentOutput{
@location(0)pixel:vec4f,}
@group(0)@binding(0)var colour_t:texture_2d<f32>;
@group(0)@binding(1)var colour_s:sampler;
var<private>uv_1:vec2f;
var<private>pixel:vec4f;
fn main_1(){
var t:vec2f;
var c:vec3f;
var i:i32=0i;
var o:vec2f;
let _e6=textureDimensions(colour_t,0i);
t=(vec2(1f)/vec2f(vec2i(_e6)));
let _e12=uv_1;
let _e13=textureSample(colour_t,colour_s,_e12);
c=(_e13.xyz*0.5f);
loop{
let _e20=i;
if!((_e20<4i)){
break;
}
{
let _e27=i;
let _e30=i;
o=((vec2f(f32((_e27&1i)),f32((_e30>>1u)))*2f)-vec2(1f));
let _e43=c;
let _e44=uv_1;
let _e45=o;
let _e46=t;
let _e49=textureSample(colour_t,colour_s,(_e44+(_e45*_e46)));
c=(_e43+(_e49.xyz*0.125f));
}
continuing{
let _e24=i;
i=(_e24+1i);
}
}
let _e54=c;
pixel=vec4f(_e54.x,_e54.y,_e54.z,1f);
return;
}
@fragment fn main(@location(0)uv:vec2f)->FragmentOutput{
uv_1=uv;
main_1();
let _e11=pixel;
return FragmentOutput(_e11);
}
`,textures:["colour"],uniforms:{name:"Post",fields:[],size:16}},up:{code:`diagnostic(off,derivative_uniformity);
struct FragmentOutput{
@location(0)pixel:vec4f,}
@group(0)@binding(0)var colour_t:texture_2d<f32>;
@group(0)@binding(1)var colour_s:sampler;
var<private>uv_1:vec2f;
var<private>pixel:vec4f;
fn main_1(){
var t:vec2f;
var c:vec3f;
let _e6=textureDimensions(colour_t,0i);
t=(vec2(1f)/vec2f(vec2i(_e6)));
let _e12=uv_1;
let _e13=textureSample(colour_t,colour_s,_e12);
c=(_e13.xyz*4f);
let _e18=c;
let _e20=uv_1;
let _e21=t;
let _e26=textureSample(colour_t,colour_s,(_e20+vec2f(_e21.x,0f)));
let _e28=uv_1;
let _e29=t;
let _e34=textureSample(colour_t,colour_s,(_e28-vec2f(_e29.x,0f)));
let _e37=uv_1;
let _e39=t;
let _e43=textureSample(colour_t,colour_s,(_e37+vec2f(0f,_e39.y)));
let _e46=uv_1;
let _e48=t;
let _e52=textureSample(colour_t,colour_s,(_e46-vec2f(0f,_e48.y)));
c=(_e18+(2f*(((_e26.xyz+_e34.xyz)+_e43.xyz)+_e52.xyz)));
let _e57=c;
let _e58=uv_1;
let _e59=t;
let _e61=textureSample(colour_t,colour_s,(_e58+_e59));
let _e63=uv_1;
let _e64=t;
let _e66=textureSample(colour_t,colour_s,(_e63-_e64));
let _e69=uv_1;
let _e70=t;
let _e72=t;
let _e77=textureSample(colour_t,colour_s,(_e69+vec2f(_e70.x,-(_e72.y))));
let _e80=uv_1;
let _e81=t;
let _e84=t;
let _e88=textureSample(colour_t,colour_s,(_e80+vec2f(-(_e81.x),_e84.y)));
c=(_e57+(((_e61.xyz+_e66.xyz)+_e77.xyz)+_e88.xyz));
let _e92=c;
let _e95=(_e92/vec3(16f));
pixel=vec4f(_e95.x,_e95.y,_e95.z,1f);
return;
}
@fragment fn main(@location(0)uv:vec2f)->FragmentOutput{
uv_1=uv;
main_1();
let _e11=pixel;
return FragmentOutput(_e11);
}
`,textures:["colour"],uniforms:{name:"Post",fields:[],size:16}},composite:{code:`diagnostic(off,derivative_uniformity);
struct Post{
lens:vec2f,grade:vec4f,warm:vec3f,}
struct FragmentOutput{
@location(0)pixel:vec4f,}
@group(1)@binding(0)var<uniform>global:Post;
@group(0)@binding(0)var depth_t:texture_2d<f32>;
@group(0)@binding(1)var depth_s:sampler;
@group(0)@binding(2)var colour_t:texture_2d<f32>;
@group(0)@binding(3)var colour_s:sampler;
@group(0)@binding(4)var bloom_t:texture_2d<f32>;
@group(0)@binding(5)var bloom_s:sampler;
@group(0)@binding(6)var shade_t:texture_2d<f32>;
@group(0)@binding(7)var shade_s:sampler;
var<private>uv_1:vec2f;
var<private>pixel:vec4f;
var<private>gl_FragCoord_1:vec4f;
fn viewZ(t:vec2f)->f32{
var t_1:vec2f;
var n:f32;
t_1=t;
let _e18=t_1;
let _e19=textureSample(depth_t,depth_s,_e18);
n=((_e19.x*2f)-1f);
let _e28=n;
return(0.26f/max((1.000009f-_e28),0.000001f));
}
fn viewPoint(t_2:vec2f)->vec3f{
var t_3:vec2f;
var z:f32;
var n_1:vec2f;
t_3=t_2;
let _e18=t_3;
let _e19=viewZ(_e18);
z=_e19;
let _e21=t_3;
n_1=((_e21*2f)-vec2(1f));
let _e28=n_1;
let _e30=global.lens;
let _e33=z;
let _e35=n_1;
let _e37=global.lens;
let _e40=z;
let _e42=z;
return vec3f(((_e28.x/_e30.x)*_e33),((_e35.y/_e37.y)*_e40),_e42);
}
fn decode(c:vec3f)->vec3f{
var c_1:vec3f;
c_1=c;
let _e18=c_1;
return pow(max(_e18,vec3(0f)),vec3(2.2f));
}
fn rolloff(c_2:vec3f)->vec3f{
var c_3:vec3f;
var peak:f32;
var start:f32=0.76f;
var d:f32;
var top:f32;
c_3=c_2;
let _e18=c_3;
let _e20=c_3;
let _e22=c_3;
peak=max(_e18.x,max(_e20.y,_e22.z));
let _e29=peak;
let _e30=start;
if(_e29<_e30){
let _e32=c_3;
return _e32;
}
let _e34=start;
d=(1f-_e34);
let _e38=d;
let _e39=d;
let _e41=peak;
let _e42=d;
let _e44=start;
top=(1f-((_e38*_e39)/((_e41+_e42)-_e44)));
let _e49=c_3;
let _e50=top;
let _e51=peak;
c_3=(_e49*(_e50/_e51));
let _e54=c_3;
let _e55=top;
let _e60=peak;
let _e61=top;
return mix(_e54,vec3(_e55),vec3((1f-(1f/((0.15f*(_e60-_e61))+1f)))));
}
fn main_1(){
var t_4:vec2f;
var c_4:vec3f;
var n_2:vec3f;
var s:vec3f;
var e:vec3f;
var w:vec3f;
var lo:vec3f;
var hi:vec3f;
var amp:vec3f;
var k:vec3f;
var lin:vec3f;
var z_1:f32;
var ao:f32=0f;
var wsum:f32=0f;
var h:vec2f;
var i:i32=0i;
var o:vec2f;
var wt:f32;
var l:f32;
var lum:f32;
var o_1:vec3f;
var q:vec2f;
let _e18=textureDimensions(colour_t,0i);
t_4=(vec2(1f)/vec2f(vec2i(_e18)));
let _e24=uv_1;
let _e25=textureSample(colour_t,colour_s,_e24);
c_4=_e25.xyz;
let _e28=uv_1;
let _e30=t_4;
let _e34=textureSample(colour_t,colour_s,(_e28+vec2f(0f,_e30.y)));
n_2=_e34.xyz;
let _e37=uv_1;
let _e39=t_4;
let _e43=textureSample(colour_t,colour_s,(_e37-vec2f(0f,_e39.y)));
s=_e43.xyz;
let _e46=uv_1;
let _e47=t_4;
let _e52=textureSample(colour_t,colour_s,(_e46+vec2f(_e47.x,0f)));
e=_e52.xyz;
let _e55=uv_1;
let _e56=t_4;
let _e61=textureSample(colour_t,colour_s,(_e55-vec2f(_e56.x,0f)));
w=_e61.xyz;
let _e64=c_4;
let _e65=n_2;
let _e66=s;
let _e68=e;
let _e69=w;
lo=min(_e64,min(min(_e65,_e66),min(_e68,_e69)));
let _e74=c_4;
let _e75=n_2;
let _e76=s;
let _e78=e;
let _e79=w;
hi=max(_e74,max(max(_e75,_e76),max(_e78,_e79)));
let _e84=lo;
let _e86=hi;
let _e90=hi;
amp=sqrt(clamp((min(_e84,(vec3(2f)-_e86))/max(_e90,vec3(0.0001f))),vec3(0f),vec3(1f)));
let _e102=amp;
let _e104=global.grade;
k=((-(_e102)*_e104.z)*0.2f);
let _e110=c_4;
let _e111=n_2;
let _e112=s;
let _e114=e;
let _e116=w;
let _e118=k;
let _e123=k;
c_4=clamp(((_e110+((((_e111+_e112)+_e114)+_e116)*_e118))/(vec3(1f)+(4f*_e123))),vec3(0f),vec3(64f));
let _e133=c_4;
let _e134=decode(_e133);
lin=_e134;
let _e136=uv_1;
let _e137=viewZ(_e136);
z_1=_e137;
let _e145=textureDimensions(shade_t,0i);
h=(vec2(1f)/vec2f(vec2i(_e145)));
loop{
let _e153=i;
if!((_e153<4i)){
break;
}
{
let _e160=i;
let _e163=i;
let _e173=h;
o=(((vec2f(f32((_e160&1i)),f32((_e163>>1u)))-vec2(0.5f))*_e173)*1.5f);
let _e180=uv_1;
let _e181=o;
let _e183=viewZ((_e180+_e181));
let _e184=z_1;
let _e187=z_1;
wt=(1f/(0.001f+(abs((_e183-_e184))/max(_e187,0.5f))));
let _e194=ao;
let _e195=uv_1;
let _e196=o;
let _e198=textureSample(shade_t,shade_s,(_e195+_e196));
let _e200=wt;
ao=(_e194+(_e198.x*_e200));
let _e203=wsum;
let _e204=wt;
wsum=(_e203+_e204);
}
continuing{
let _e157=i;
i=(_e157+1i);
}
}
let _e206=ao;
let _e207=wsum;
ao=(_e206/_e207);
let _e209=lin;
l=dot(_e209,vec3f(0.2126f,0.7152f,0.0722f));
let _e216=lin;
let _e218=ao;
let _e219=global.grade;
let _e225=l;
lin=(_e216*mix(1f,_e218,(_e219.y*(1f-(0.55f*smoothstep(0.25f,0.8f,_e225))))));
let _e232=lin;
let _e233=uv_1;
let _e234=textureSample(bloom_t,bloom_s,_e233);
let _e236=global.grade;
lin=(_e232+(_e234.xyz*_e236.x));
let _e240=lin;
let _e241=global.grade;
lin=(_e240*_e241.w);
let _e244=lin;
lum=dot(_e244,vec3f(0.2126f,0.7152f,0.0722f));
let _e251=lum;
let _e253=lin;
let _e259=lum;
lin=mix(vec3(_e251),_e253,vec3((1f+(0.08f*(1f-smoothstep(0f,0.6f,_e259))))));
let _e266=lin;
let _e267=lin;
let _e268=global.warm;
let _e272=lum;
lin=mix(_e266,(_e267*_e268),vec3((smoothstep(0.35f,1.2f,_e272)*0.18f)));
let _e278=lin;
let _e282=rolloff(max(_e278,vec3(0f)));
o_1=pow(_e282,vec3(0.45454544f));
let _e289=uv_1;
q=(_e289-vec2(0.5f));
let _e294=o_1;
let _e299=q;
o_1=(_e294*mix(0.9f,1f,smoothstep(0.9f,0.3f,length((_e299*vec2f(1.15f,1f))))));
let _e309=o_1;
let _e310=gl_FragCoord_1;
o_1=(_e309+vec3(((fract((sin(dot(_e310.xy,vec2f(12.9898f,78.233f)))*43758.547f))-0.5f)/255f)));
let _e326=o_1;
pixel=vec4f(_e326.x,_e326.y,_e326.z,1f);
return;
}
@fragment fn main(@location(0)uv:vec2f,@builtin(position)gl_FragCoord:vec4f)->FragmentOutput{
uv_1=uv;
gl_FragCoord_1=gl_FragCoord;
main_1();
let _e31=pixel;
return FragmentOutput(_e31);
}
`,textures:["depth","colour","bloom","shade"],uniforms:{name:"Post",fields:[{name:"lens",type:"vec2",len:0,sampler:!1,offset:0},{name:"grade",type:"vec4",len:0,sampler:!1,offset:16},{name:"warm",type:"vec3",len:0,sampler:!1,offset:32}],size:48}}};
