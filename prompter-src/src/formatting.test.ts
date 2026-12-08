import {describe,it,expect} from 'vitest';
import {clipboardScript,formattedSegments,htmlToMarkdown,parseScript,safeEditorHTML,spans} from './formatting';
describe('formatted scripts without changing the sync schema',()=>{
  it('keeps plain text punctuation, whitespace and newlines intact',()=>{const text='  Tiếng Việt!\n\nDòng hai.  \n';expect(parseScript(text)).toEqual({plain:text,bold:[]});});
  it('maps bold across sentence boundaries onto plain offsets',()=>{
    const source='Mở đầu. **Thành công bắt đầu từ con người bạn trở thành. Cố lên!**\nKết thúc.';
    const result=formattedSegments(source);expect(result.plain).not.toContain('**');expect(result.segments).toHaveLength(4);
    expect(result.segments[1].text).toBe('Thành công bắt đầu từ con người bạn trở thành.');
    expect(spans(result,result.segments[1].start,result.segments[1].end).every(item=>item.bold)).toBe(true);
    expect(spans(result,0,7).every(item=>!item.bold)).toBe(true);
  });
  it('accepts Notion bold tags, font weight, paragraphs and lists as data',()=>{
    const html='<p>Xin <strong>chào</strong> <b>bạn</b>.</p><p><span style="font-weight:700">Cố lên</span>.</p><ul><li>Một</li><li>Hai</li></ul>';
    expect(htmlToMarkdown(html)).toBe('Xin **chào** **bạn**.\n\n**Cố lên**.\n\n• Một\n• Hai');
  });
  it('drops executable/resource nodes and never emits untrusted HTML',()=>{
    const html='<p onclick="alert(1)">Chào <strong>x</strong><script>alert(2)</script><img src="https://evil.test/a" onerror="alert(3)"><svg onload="alert(4)">bad</svg></p>';
    const value=clipboardScript(html,'fallback');expect(value).toBe('Chào **x**');
    expect(safeEditorHTML(value)).toBe('Chào <strong>x</strong>');
    expect(safeEditorHTML('<img src=x onerror=alert(1)>')).toContain('&lt;img');
  });
  it('renders existing Super Content HTML without mutating the source',()=>{const source='<p>Một <b>ý</b>.</p>';expect(formattedSegments(source).plain).toBe('Một ý.');expect(source).toContain('<b>');});
  it('keeps ordered list markers on screen but out of recognition and sentence IDs',()=>{
    const source=htmlToMarkdown('<ol><li><b>Thứ nhất.</b></li><li>Thứ hai.</li></ol>');
    expect(source).toBe('1. **Thứ nhất.**\n2. Thứ hai.');
    const formatted=formattedSegments(source);expect(formatted.segments.map(segment=>segment.text)).toEqual(['Thứ nhất.','Thứ hai.']);
    expect(spans(formatted,formatted.segments[0].displayStart,formatted.segments[0].end).map(span=>span.text).join('')).toBe('1. Thứ nhất.');
  });
});
