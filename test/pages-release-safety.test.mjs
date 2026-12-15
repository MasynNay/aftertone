import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const workflow=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
const publishGuard="github.ref == 'refs/heads/main' && github.event_name != 'pull_request'";
test('Pages production artifact and deploy job both require the main branch',()=>{
  const artifact=workflow.slice(workflow.indexOf('- name: Upload GitHub Pages artifact'),workflow.indexOf('\n  deploy:'));
  const deploy=workflow.slice(workflow.indexOf('\n  deploy:'));
  assert.ok(artifact.includes('if: '+publishGuard));
  assert.ok(deploy.includes('if: '+publishGuard));
  assert.match(deploy,/needs: test-and-build/);
  assert.match(deploy,/environment:\s*\n\s*name: github-pages/);
  assert.match(workflow,/permissions:\s*\n\s*contents: read/);
});
test('browser dependency retry is bounded, fails closed and leaves both browser checks required',()=>{
  const install=workflow.slice(workflow.indexOf('- name: Install Playwright'),workflow.indexOf('- name: Smoke-test the actual homepage'));
  assert.match(install,/for attempt in 1 2 3; do/);
  assert.match(install,/if python -m playwright install --with-deps chromium firefox; then\s*exit 0/);
  assert.match(install,/if \[ "\$attempt" -eq 3 \]; then[\s\S]*?exit 1/);
  assert.doesNotMatch(install,/--allow-unauthenticated|AllowInsecureRepositories|continue-on-error|\|\| true/);
  for(const name of ['Smoke-test the actual homepage and app in Chromium','Smoke-test Firefox homepage, app navigation and keyboard access']){
    const start=workflow.indexOf('- name: '+name);
    assert.ok(start>=0,name);
    const step=workflow.slice(start,workflow.indexOf('\n      - name:',start+1));
    assert.match(step,/run: python scripts\/browser-smoke\.py/);
    assert.doesNotMatch(step,/continue-on-error|if:|\|\| true/);
  }
});
