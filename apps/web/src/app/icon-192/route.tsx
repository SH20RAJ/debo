import { ImageResponse } from 'next/og';
import { DeboMark } from '../../components/brand/debo-mark';

export async function GET() {
  return new ImageResponse(
    <div style={{ display:'flex', width:'100%', height:'100%', alignItems:'center', justifyContent:'center', background:'#101B35' }}>
      <DeboMark size={192} />
    </div>,
    { width:192, height:192 },
  );
}
