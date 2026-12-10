export function mapUrl(value, embed=false){
 if(typeof value!=='string'||!value.trim()||value.length>4000)return '';
 try{const u=new URL(value.trim());if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
 const google=['www.google.com','maps.google.com','google.com'].includes(u.hostname);
 if(embed)return google&&u.pathname==='/maps/embed'&&u.searchParams.has('pb')?u.href:'';
 return (google&&(u.pathname==='/maps'||u.pathname.startsWith('/maps/'))&&!u.pathname.startsWith('/maps/embed'))||(u.hostname==='maps.app.goo.gl'&&u.pathname.length>1)||(u.hostname==='goo.gl'&&u.pathname.startsWith('/maps/'))?u.href:'';
 }catch{return '';}
}
