/* GameHub opt-in release pin redirect. Include in live index.html only after testing.
   Only pinned accounts on this browser redirect. No PIN = existing homepage unchanged.
   Older preview pages are stored alongside this file in /public/. */
(()=>{'use strict';
 const paths={v2:'/v2.html',v3:'/v3.html',v4:'/gamehub-v4-preview.html'};
 const url=new URL(window.location.href);
 if(url.searchParams.has('version') || url.searchParams.has('skip_version_redirect'))return;
 if(!(/^\/$|\/index\.html$/.test(url.pathname)))return;
 let selected=null;
 try{selected=localStorage.getItem('gamehub_release_pin_v1')}catch{}
 if(Object.prototype.hasOwnProperty.call(paths, selected))location.replace(paths[selected]);
})();
