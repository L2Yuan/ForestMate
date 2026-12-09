// Narrow spaces belong to display text only. Keep ISO values for storage.
export function dateLabel(iso,year=true){
  const [y,m,d]=iso.split("-");
  return (year?y+" 年 ":"")+Number(m)+" 月 "+Number(d)+" 日";
}
