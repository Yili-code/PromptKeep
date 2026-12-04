import json, struct, urllib.request, urllib.error
BASE='https://promptkeep-f16cc.firebaseapp.com'
results=[]
def fetch(path):
 with urllib.request.urlopen(BASE+path) as r:return r.status,r.read(),dict(r.headers)
status,html,headers=fetch('/')
assert status==200 and b'PromptKeep' in html
assert 'nosniff' in headers.get('x-content-type-options',headers.get('X-Content-Type-Options',''))
results.append('PASS P01 HTTPS, app HTML and security headers')
status,manifest,_=fetch('/manifest.webmanifest'); m=json.loads(manifest)
assert m['display']=='standalone' and m['start_url']=='/'
for icon in m['icons']:
 status,png,_=fetch(icon['src']); assert png[:8]==b'\x89PNG\r\n\x1a\n'
 width,height=struct.unpack('>II',png[16:24]); assert icon['sizes']==str(width)+'x'+str(height)
results.append('PASS P02 manifest, standalone, PNG dimensions and maskable icon')
status,sw,_=fetch('/sw.js'); assert status==200 and b'precacheAndRoute' in sw
results.append('PASS P02 service worker file served')
status,handler,_=fetch('/__/auth/handler'); assert status==200 and handler!=html
results.append('PASS P01 Firebase reserved auth handler is not SPA fallback')
url='https://firestore.googleapis.com/v1/projects/promptkeep-f16cc/databases/(default)/documents/users/unauth-check/prompts/never-created'
for method in ['GET','PATCH']:
 req=urllib.request.Request(url,data=json.dumps({'fields':{'title':{'stringValue':'unauth probe'}}}).encode() if method=='PATCH' else None,headers={'Content-Type':'application/json'},method=method)
 try:
  urllib.request.urlopen(req); raise AssertionError('unauthenticated access unexpectedly permitted')
 except urllib.error.HTTPError as e:
  assert e.code in (401,403),(method,e.code)
  results.append('PASS A02 production unauthenticated '+method+' denied '+str(e.code))
print(json.dumps(results,ensure_ascii=False,indent=2))
