// Only cosmetic settings cross the live ride boundary. Never serialise
// measurements, training history or the names of a rider's saved builds.
export function visibleStyle(value) {
  if(!value || typeof value!=="object" || Array.isArray(value))return {};
  const result={};
  // Every rider, paint and fit option is a three-way visual preset. Numeric
  // measurements, age in years and raw profile data are never accepted.
  for(const key of ["build","stature","face","ageLook","beard","glasses","hair","hairTint","finish","bars","geometry","saddle","number"]){
    const n=value[key];
    if(Number.isInteger(n)&&n>0&&n<=(key==="number"?999:2))result[key]=n;
  }
  for(const key of ["primary","secondary","framePaint","helmetPaint"]){
    const colour=value[key];
    if(typeof colour==="string"&&/^#[\da-f]{6}$/i.test(colour))result[key]=colour;
  }
  return result;
}

// Shared by rider setup and local kit storage. Never part of visibleStyle.
export const pressures=Array.from({length:10},(_,i)=>30+i*10);
