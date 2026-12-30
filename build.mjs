// Vercel 배포용. 사이트 파일을 dist에 모으고 환경 변수로 config.js를 채웁니다.
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();

if (!url !== !key) throw new Error('SUPABASE_URL과 SUPABASE_PUBLISHABLE_KEY를 둘 다 넣어 주세요.');
// 이 값은 방문자에게 공개되므로 비밀 키면 배포를 멈춥니다.
if (key && !key.startsWith('sb_publishable_')) {
  let role;
  try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role; } catch {}
  if (role !== 'anon') throw new Error('공개용 키(publishable 또는 anon)만 넣을 수 있습니다.');
}

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
for (const f of ['index.html', 'icons.js', 'mermaid.js', 'route.js']) copyFileSync(f, `dist/${f}`);
writeFileSync('dist/config.js', `window.ARCH_FLOW = ${JSON.stringify({ url, key, create: process.env.ALLOW_CREATE === 'true' })};\n`);
console.log(url ? '온라인 저장: 켜짐' : '온라인 저장: 꺼짐 (환경 변수 없음)');
