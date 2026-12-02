import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtmlText,
  escapeAttrHtml,
  escapeHtml,
  dataAction
} from '../../src/ui/html.js';

describe('html escape helpers', () => {
  it('escapes text and attribute forms', () => {
    assert.equal(escapeHtmlText(`a <b> & "c"`), 'a &lt;b&gt; &amp; &quot;c&quot;');
    assert.equal(escapeAttrHtml(`it's`), 'it&#39;s');
    assert.equal(escapeHtml('<x>'), '&lt;x&gt;');
  });

  it('builds data-action attributes with JSON args', () => {
    assert.equal(dataAction('signOut'), 'data-action="signOut"');
    assert.equal(
      dataAction('setAuthTab', 'signin'),
      'data-action="setAuthTab" data-args="[&quot;signin&quot;]"'
    );
    assert.equal(
      dataAction('zoomHubMap', 1.15, 'roadmap'),
      'data-action="zoomHubMap" data-args="[1.15,&quot;roadmap&quot;]"'
    );
  });
});
