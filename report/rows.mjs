// Shared by the CLI export and the offline viewer. CSVs use the same columns.
export function wiringCsv(lines){
  const cell=value=>{
    const s=String(value);
    // Spreadsheet programs can interpret a leading operator as a formula.
    const guard=/^[\s\u0000-\u001f]*[=+@-]/u.test(s)?"'":'';
    return '"'+guard+s.replaceAll('"','""')+'"';
  };
  const tag=p=>p?p.ref+'.'+p.pin:'-';
  const outcome=l=>Object.hasOwn(l,'lockedAt')&&l.reason!=='LOCK_VIOLATION'?l.reason+'+LOCK_VIOLATION':l.reason;
  const rows=[['wire','A','netA','B','netB','outcome'],
    ...lines.map(l=>[l.wire,tag(l.a),l.a?.net??'',tag(l.b),l.b?.net??'',outcome(l)])];
  return '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
}

export function assembly(record){
  const r=record.original??record;
  if(record.separate)return {...record.separate,independentProcess:true};
  if(!r.independent)return null;
  // A compact aligned result already carries all relevant lines.
  return {...r.independent,...r.tableDetail,independentProcess:false,
    lines:r.tableDetail?.lines??(r.independent.agrees?r.verification?.lines??r.lines:[])};
}
