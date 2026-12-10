export function fail(message,status=400){throw Object.assign(new Error(message),{status});}
export function text(v,max=255){if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail('Invalid text');return v.trim();}
export function num(v,min,max){if((typeof v!=='number'&&typeof v!=='string')||String(v).trim()==='')fail('Number required');const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)fail('Number out of range');return n;}
export function integer(v,min=1,max=2147483647){const n=num(v,min,max);if(!Number.isInteger(n))fail('Whole number required');return n;}
export function money(v){const n=num(v,0.01,99999999.99);if(Math.abs(n*100-Math.round(n*100))>0.00001)fail('Use at most two decimal places');return n.toFixed(2);}
export function date(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))fail('Invalid date');const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)fail('Invalid date');return v;}
