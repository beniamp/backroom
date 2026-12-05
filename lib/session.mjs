// Browser storage is untrusted and may belong to an older app version.
export function recoverSession(saved, cards) {
 if (!saved) return {cards,index:0,paused:false,request:null,results:[],last:null,retry:false};
 const value=JSON.parse(saved);
 if (!value || !Array.isArray(value.cards) || !value.cards.every(c=>c && typeof c.id==="string" && typeof c.question==="string" && typeof c.answer==="string" && Number.isInteger(c.version)) || !Number.isInteger(value.index) || value.index<0 || value.index>value.cards.length || !Array.isArray(value.results) || value.results.length!==value.index || !value.results.every(r=>["remembered","forgot","skipped"].includes(r))) throw new Error("Invalid saved session");
 return value;
}
