import { describe, expect, test } from "bun:test";
import { noteHasText, plainTextToHtml, sanitizeNoteHtml } from "./note-html";

describe("sanitizeNoteHtml", () => {
  test("keeps the editor's formatting tags and drops every attribute", () => {
    expect(sanitizeNoteHtml('<b style="color:red" onclick="x()">Hi</b> <i>there</i><ul><li class="a">one</li></ul>')).toBe("<b>Hi</b> <i>there</i><ul><li>one</li></ul>");
  });
  test("removes scripts with their content, and tags that aren't allowed", () => {
    expect(sanitizeNoteHtml('a<script>alert(1)</script>b<img src=x onerror=alert(1)>c<a href="javascript:x">d</a>')).toBe("abcd");
  });
  test("escapes a stray angle bracket and keeps entities as text", () => {
    expect(sanitizeNoteHtml("1 < 2 and 3 > 2 &lt;b&gt;")).toBe("1 &lt; 2 and 3 &gt; 2 &lt;b&gt;");
  });
  test("normalises tag case and self-closing breaks", () => {
    expect(sanitizeNoteHtml("<B>x</B><BR/><br />y")).toBe("<b>x</b><br><br>y");
  });
});

describe("note text helpers", () => {
  test("noteHasText ignores empty tags and spaces", () => {
    expect(noteHasText("<div><br></div>")).toBe(false);
    expect(noteHasText("<b>&nbsp;</b>")).toBe(false);
    expect(noteHasText("<div>hello</div>")).toBe(true);
  });
  test("plain text becomes safe HTML with line breaks", () => {
    expect(plainTextToHtml("a < b\nc & d")).toBe("a &lt; b<br>c &amp; d");
  });
});
