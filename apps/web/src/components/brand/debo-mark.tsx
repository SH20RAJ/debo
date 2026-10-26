import type { CSSProperties } from 'react';

export function DeboMark({ size = 420 }: { size?: number }) {
  const px = (n: number) => Math.round(size * n);
  const shell: CSSProperties = { width:px(.78), height:px(.70), position:'absolute', left:'11%', top:'27%', borderRadius:'34%', background:'linear-gradient(145deg,#fff 0%,#F8FAFC 48%,#DCE8F7 100%)', border:`${Math.max(4,px(.018))}px solid #A9BFDC`, boxShadow:'0 18px 32px rgba(0,0,0,.22)', display:'flex', alignItems:'center', justifyContent:'center' };
  const face: CSSProperties = { width:'78%', height:'70%', borderRadius:'32%', background:'linear-gradient(180deg,#182B4B,#0B1428)', border:`${Math.max(3,px(.014))}px solid #20395F`, display:'flex', alignItems:'center', justifyContent:'center', position:'relative' };
  const ear: CSSProperties = { position:'absolute', top:'47%', width:'14%', height:'30%', borderRadius:px(.07), background:'linear-gradient(140deg,#67E8F9,#3B82F6)', border:`${Math.max(3,px(.014))}px solid #2457AD` };
  const leaf: CSSProperties = { width:'19%', height:'17%', background:'linear-gradient(140deg,#A3F76A,#21A65C)', borderRadius:'90% 0 90% 0', border:'3px solid #276749', position:'absolute', top:'9%' };
  return <div style={{ width:size, height:size, position:'relative', display:'flex', alignItems:'center', justifyContent:'center', background:'#101B35', borderRadius:px(.23), overflow:'hidden' }}>
    <div style={{ ...leaf, left:'29%', transform:'rotate(-24deg)' }} /><div style={{ ...leaf, left:'51%', transform:'rotate(24deg)' }} /><div style={{ position:'absolute', top:'24%', width:'6%', height:'11%', background:'#276749', borderRadius:20 }} />
    <div style={{ ...ear, left:'5%' }} /><div style={{ ...ear, right:'5%' }} />
    <div style={shell}><div style={face}>
      <div style={{ position:'absolute', left:'20%', top:'34%', width:'20%', height:'15%', borderTop:`${Math.max(5,px(.022))}px solid #67E8F9`, borderRadius:'50%' }} /><div style={{ position:'absolute', right:'20%', top:'34%', width:'20%', height:'15%', borderTop:`${Math.max(5,px(.022))}px solid #67E8F9`, borderRadius:'50%' }} />
      <div style={{ position:'absolute', bottom:'26%', left:'42%', width:'16%', height:'11%', borderBottom:`${Math.max(4,px(.018))}px solid #67E8F9`, borderRadius:'50%' }} /><div style={{ position:'absolute', bottom:'25%', left:'13%', width:'13%', height:'6%', borderRadius:999, background:'#168BFF' }} /><div style={{ position:'absolute', bottom:'25%', right:'13%', width:'13%', height:'6%', borderRadius:999, background:'#168BFF' }} />
    </div></div><div style={{ position:'absolute', bottom:'7%', left:'43%', width:'14%', height:'7%', borderRadius:12, background:'#3B82F6', display:'flex', alignItems:'center', justifyContent:'center', color:'white', fontSize:px(.055), fontWeight:800 }}>D</div>
  </div>;
}
