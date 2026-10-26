import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name:'Debo — Your AI companion',
    short_name:'Debo',
    description:'Your AI companion for a more organized, capable life.',
    start_url:'/',
    display:'standalone',
    background_color:'#101B35',
    theme_color:'#101B35',
    icons:[
      {src:'/icon-192',sizes:'192x192',type:'image/png',purpose:'any'},
      {src:'/icon',sizes:'512x512',type:'image/png',purpose:'any'},
      {src:'/icon-maskable',sizes:'512x512',type:'image/png',purpose:'maskable'},
      {src:'/brand/debo-mascot.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}
    ]
  };
}
