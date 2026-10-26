import { ImageResponse } from 'next/og';
import { DeboMark } from '../components/brand/debo-mark';
export const size = { width:180, height:180 };
export const contentType = 'image/png';
export default function AppleIcon() { return new ImageResponse(<div style={{ display:'flex', width:'100%', height:'100%' }}><DeboMark size={180}/></div>, size); }
