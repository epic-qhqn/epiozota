/** Fast pure-TypeScript two-way Epiozota DSL parser & serializer for live Split-View Editor.
 *
 * Syntax (Azota-inspired, cleaner - no HTML-entity leaks or broken auto-numbering glyphs):
 *   [!b:$PHẦN I. TRẮC NGHIỆM:$]
 *   [!sub:$Hướng dẫn phụ$]
 *   Câu 1: (0.25đ) [NB] Nội dung câu hỏi $x^2 + 1 = 0$
 *   [img:$img_001$]
 *   [tbl:$tbl_001$]
 *     A. Đáp án A
 *     *B. Đáp án đúng B
 *     C. [img:$img_002$]    D. Đáp án D
 *     Lời giải: ...
 *
 * True / False:
 *   Câu 2: Xét các phát biểu sau:
 *     *a) Phát biểu đúng
 *     !b) Phát biểu sai
 *     c) Chưa đánh dấu
 *
 * Short Answer:
 *   Câu 3: Giá trị pi?
 *     Đáp án: 3,14; 3.14
 */
import type {
  ContentSegment,
  ExamOption,
  ExamSubItem,
  GroupDTO,
  QuestionDTO,
  QuestionType,
  RichTable,
} from "../types";

const GROUP_TAG_RE = /^\[!b:\$(.+?)\$\]$/;
const SUB_TAG_RE = /^\[!sub:\$(.+?)\$\]$/;
const GROUP_PLAIN_RE = /^(?:PHẦN\s+[IVX\d]+[\.:\s]|PART\s+\d+[\.:\s]|NHÓM\s+\d+[\.:\s])/i;
const QUESTION_HEADER_RE =
  /^(Câu|Bài|Question)\s*(\d+)(?:\s*\(([\d.,]+)\s*đ(?:iểm)?\))?(?:\s*\[(NB|TH|VD|VDC)\])?\s*[:\.]\s*(.*)$/i;
const POST_COLON_PTS_RE = /^\(([\d.,]+)\s*đ(?:iểm)?\)\s*/i;
const POST_COLON_COG_RE = /^\[(NB|TH|VD|VDC)\]\s*/i;

function parseQuestionHeaderLine(line: string): {
  displayNumber: string;
  points: number | null;
  cognitiveLevel: string | null;
  rest: string;
} | null {
  const m = line.match(QUESTION_HEADER_RE);
  if (!m) return null;
  let points: number | null = m[3] ? parseFloat(m[3].replace(",", ".")) : null;
  if (points !== null && !Number.isFinite(points)) points = null;
  let cognitiveLevel: string | null = m[4] ? m[4].toUpperCase() : null;
  let rest = (m[5] || "").trim();

  // Support post-colon tags in either order: "Câu 1: (0.25đ) [NB] ..." or "Câu 1: [NB] (0.25đ) ..."
  for (let i = 0; i < 2; i++) {
    const mp = rest.match(POST_COLON_PTS_RE);
    if (mp && points === null) {
      const pVal = parseFloat(mp[1].replace(",", "."));
      if (Number.isFinite(pVal)) points = pVal;
      rest = rest.slice(mp[0].length).trim();
      continue;
    }
    const mc = rest.match(POST_COLON_COG_RE);
    if (mc && cognitiveLevel === null) {
      cognitiveLevel = mc[1].toUpperCase();
      rest = rest.slice(mc[0].length).trim();
      continue;
    }
    break;
  }

  return {
    displayNumber: m[2],
    points,
    cognitiveLevel,
    rest,
  };
}
const EXPLANATION_RE = /^(?:Lời\s*giải|Giải\s*thích|Hướng\s*dẫn\s*giải)\s*[:\.]\s*(.*)$/i;
const SHORT_ANS_RE = /^(?:Đáp\s*án|Đáp\s*số)\s*[:\.]\s*(.*)$/i;
const ESSAY_TAG_RE = /^\[Tự\s*luận\]$/i;
const FIXED_GROUP_RE = /^\[!fixed\]$/i;
const TRANSCRIPT_SINGLE_RE = /^\[!transcript:\$(.+)\$\]$/i;
const TRANSCRIPT_OPEN_RE = /^\[!transcript:\$(.*)$/i;

const TOKEN_RE =
  /(\[img:\$([A-Za-z0-9_.-]+)\$\]|\[audio:\$([A-Za-z0-9_.-]+)\$(?:\|([^\]]*))?\]|\$\$(.+?)\$\$|(?<!\\)\$([^\s$](?:[^$\n]*?[^\s$])?)\$)/g;
const INLINE_TABLE_RE = /\[tbl:\$([A-Za-z0-9_.-]+)\$\]/g;

export function parseInlineTokens(
  text: string,
  mediaManifest: Record<string, string> = {}
): ContentSegment[] {
  if (!text) return [];
  const lines = text.split("\n");
  const out: ContentSegment[] = [];

  lines.forEach((line, lIdx) => {
    if (lIdx > 0) out.push({ kind: "br", text: "\n" });
    let pos = 0;
    TOKEN_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = TOKEN_RE.exec(line)) !== null) {
      if (m.index > pos) {
        out.push({ kind: "text", text: line.slice(pos, m.index) });
      }
      if (m[2]) {
        const imgId = m[2];
        out.push({
          kind: "image",
          image_id: imgId,
          image_url: mediaManifest[imgId] || undefined,
        });
      } else if (m[3]) {
        const audioId = m[3];
        const rawMeta = m[4] || "";
        let maxPlays: number | null = null;
        let audioTitle: string | null = null;
        for (const part of rawMeta.split("|")) {
          const kv = part.trim();
          const maxMatch = /^max=(\d+)$/i.exec(kv);
          if (maxMatch) {
            const parsed = Number(maxMatch[1]);
            if (Number.isFinite(parsed)) maxPlays = Math.max(0, Math.min(20, Math.round(parsed)));
            continue;
          }
          const titleMatch = /^title=(.+)$/i.exec(kv);
          if (titleMatch) {
            audioTitle = titleMatch[1].trim();
          }
        }
        out.push({
          kind: "audio",
          audio_id: audioId,
          audio_url: mediaManifest[audioId] || undefined,
          audio_max_plays: maxPlays,
          audio_title: audioTitle,
        });
      } else if (m[5] || m[6]) {
        const latex = (m[5] || m[6]).trim();
        if (m[6] && /^\d+(?:[.,]\d+)?$/.test(latex)) {
          out.push({ kind: "text", text: m[0] });
        } else {
          out.push({ kind: "math", text: latex, latex });
        }
      }
      pos = m.index + m[0].length;
    }
    if (pos < line.length) {
      out.push({ kind: "text", text: line.slice(pos) });
    }
  });
  return out;
}

function splitInlineMcqOptions(
  line: string,
  expectedNext: string,
  mediaManifest: Record<string, string>
): ExamOption[] | null {
  const re = /(?:^|(?<=[\s\t]))(\*?)([A-H])[\.\)]\s*/g;
  const matches: RegExpExecArray[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    matches.push(m);
  }
  if (!matches.length) return null;

  const ordered: RegExpExecArray[] = [];
  let curOrd = expectedNext.charCodeAt(0);
  for (const mt of matches) {
    const k = mt[2];
    if (k.charCodeAt(0) === curOrd) {
      ordered.push(mt);
      curOrd += 1;
    } else if (ordered.length === 0 && expectedNext === "A" && k === "A" && mt.index <= 4) {
      ordered.push(mt);
      curOrd = "B".charCodeAt(0);
    }
  }
  if (!ordered.length) return null;

  const opts: ExamOption[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const mt = ordered[i];
    const start = mt.index + mt[0].length;
    const end = i + 1 < ordered.length ? ordered[i + 1].index : line.length;
    const rawBody = line.slice(start, end).trim();
    const segs = parseInlineTokens(rawBody, mediaManifest);
    const plain = segs
      .filter((s) => s.kind === "text" || s.kind === "math")
      .map((s) => (s.kind === "math" ? `$${s.latex}$` : s.text))
      .join("")
      .trim();
    opts.push({
      key: mt[2],
      text: plain,
      segments: segs,
      is_correct: Boolean(mt[1]),
      marker_reason: mt[1] ? "asterisk" : null,
    });
  }
  return opts;
}

function splitInlineTfItems(
  line: string,
  expectedNext: string,
  mediaManifest: Record<string, string>
): ExamSubItem[] | null {
  const re = /(?:^|(?<=[\s\t]))([*!]?)([a-h])\)\s*/g;
  const matches: RegExpExecArray[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    matches.push(m);
  }
  if (!matches.length) return null;

  const ordered: RegExpExecArray[] = [];
  let curOrd = expectedNext.charCodeAt(0);
  for (const mt of matches) {
    const k = mt[2];
    if (k.charCodeAt(0) === curOrd) {
      ordered.push(mt);
      curOrd += 1;
    } else if (ordered.length === 0 && expectedNext === "a" && k === "a" && mt.index <= 4) {
      ordered.push(mt);
      curOrd = "b".charCodeAt(0);
    }
  }
  if (!ordered.length) return null;

  return ordered.map((mt, i) => {
    const start = mt.index + mt[0].length;
    const end = i + 1 < ordered.length ? ordered[i + 1].index : line.length;
    const rawBody = line.slice(start, end).trim();
    const segs = parseInlineTokens(rawBody, mediaManifest);
    const plain = segs
      .filter((s) => s.kind === "text" || s.kind === "math")
      .map((s) => (s.kind === "math" ? `$${s.latex}$` : s.text))
      .join("")
      .trim();
    const flag = mt[1];
    return {
      key: mt[2],
      text: plain,
      segments: segs,
      answer: flag === "*" ? true : flag === "!" ? false : null,
      marker_reason: flag ? "dsl" : null,
    };
  });
}

function inferTypeHint(title: string): string | null {
  const t = title.toLowerCase();
  if (t.includes("đúng") && t.includes("sai")) return "true_false";
  if (t.includes("trả lời ngắn") || t.includes("điền từ") || t.includes("điền khuyết")) return "short_answer";
  if (t.includes("tự luận")) return "essay";
  if (t.includes("nhiều phương án") || t.includes("nhiều lựa chọn") || t.includes("khách quan")) return "mcq";
  return null;
}

export function parseDslToGroups(
  dslText: string,
  mediaManifest: Record<string, string> = {},
  tablesManifest: Record<string, RichTable> = {}
): GroupDTO[] {
  const rawLines = dslText.replace(/\r\n/g, "\n").split("\n");
  const groups: GroupDTO[] = [];
  let curGroup: GroupDTO | null = null;
  let curQ: QuestionDTO | null = null;
  let curStemRawLines: string[] = [];
  let curExplLines: string[] = [];
  let inExpl = false;
  let inTranscript: "group" | "question" | null = null;
  let transcriptBuf: string[] = [];
  let globalIdx = 0;

  const flushTranscript = () => {
    if (!inTranscript) return;
    const text = transcriptBuf.join("\n").trim();
    if (inTranscript === "question" && curQ) {
      curQ.transcript = curQ.transcript ? `${curQ.transcript}\n${text}` : text;
    } else if (inTranscript === "group" && curGroup) {
      curGroup.transcript = curGroup.transcript ? `${curGroup.transcript}\n${text}` : text;
    }
    inTranscript = null;
    transcriptBuf = [];
  };

  const ensureGroup = (): GroupDTO => {
    if (!curGroup) {
      curGroup = {
        id: `g_${groups.length + 1}`,
        order_index: groups.length + 1,
        title: `Nhóm ${groups.length + 1}`,
        subtitle: "",
        passage_text: "",
        passage_segments: [],
        passage_tables: [],
        question_type_hint: null,
        fixed_order: false,
        questions: [],
      };
      groups.push(curGroup);
    }
    return curGroup;
  };

  const flushQ = () => {
    if (!curQ) return;
    const rawStem = curStemRawLines.join("\n").trim();
    // Extract [tbl:$...$] tokens from stem
    const cleanStemLines: string[] = [];
    for (const ln of rawStem.split("\n")) {
      let remaining = ln;
      INLINE_TABLE_RE.lastIndex = 0;
      let tm: RegExpExecArray | null;
      while ((tm = INLINE_TABLE_RE.exec(ln)) !== null) {
        const tbl = tablesManifest[tm[1]];
        if (tbl) {
          curQ.stem_tables.push({ ...tbl, table_id: tm[1] });
        }
        remaining = remaining.replace(tm[0], "");
      }
      INLINE_TABLE_RE.lastIndex = 0;
      const hadTable = INLINE_TABLE_RE.test(ln);
      if (remaining.trim() || !hadTable) {
        cleanStemLines.push(remaining);
      }
    }
    const stemJoin = cleanStemLines.join("\n").trim();
    curQ.stem_segments = parseInlineTokens(stemJoin, mediaManifest);
    curQ.stem_text = stemJoin;
    curQ.explanation_text = curExplLines.join("\n").trim();

    if (curQ.sub_items.length > 0) curQ.type = "true_false";
    else if (curQ.options.length > 0) curQ.type = "mcq";
    else if (curQ.accepted_answers.length > 0) curQ.type = "short_answer";
    else if (curGroup?.question_type_hint === "short_answer") curQ.type = "short_answer";
    else if (curGroup?.question_type_hint === "essay") curQ.type = "essay";

    // Compute light warnings
    const warnings: string[] = [];
    if (curQ.type === "mcq") {
      if (curQ.options.length < 2) warnings.push("Thiếu phương án trả lời.");
      else if (curQ.options.length !== 4) warnings.push(`Có ${curQ.options.length} phương án.`);
      if (!curQ.options.some((o) => o.is_correct)) warnings.push("Chưa chọn đáp án đúng (thêm dấu * trước đáp án).");
    } else if (curQ.type === "true_false") {
      if (curQ.sub_items.length < 2) warnings.push("Câu Đúng/Sai có ít hơn 2 ý.");
      if (!curQ.sub_items.some((s) => s.answer !== null)) warnings.push("Chưa đánh dấu Đúng (*a)) / Sai (!a)).");
    } else if (curQ.type === "short_answer") {
      if (!curQ.accepted_answers.length) warnings.push("Chưa nhập đáp án.");
    }
    curQ.warnings = warnings;
    curQ.confidence = warnings.length === 0 ? 1.0 : 0.7;

    ensureGroup().questions.push(curQ);
    curQ = null;
    curStemRawLines = [];
    curExplLines = [];
    inExpl = false;
  };

  for (let li = 0; li < rawLines.length; li++) {
    const raw = rawLines[li];
    const trimmed = raw.trim();

    if (inTranscript) {
      const closeIdx = raw.lastIndexOf("$]");
      if (closeIdx >= 0) {
        const piece = raw.slice(0, closeIdx).trim();
        if (piece) transcriptBuf.push(piece);
        flushTranscript();
      } else {
        transcriptBuf.push(raw.trimEnd());
      }
      continue;
    }

    if (!trimmed) {
      if (inExpl && curExplLines.length) curExplLines.push("");
      continue;
    }

    const trSingle = trimmed.match(TRANSCRIPT_SINGLE_RE);
    if (trSingle) {
      const content = trSingle[1].trim();
      if (curQ) {
        curQ.transcript = curQ.transcript ? `${curQ.transcript}\n${content}` : content;
      } else if (curGroup) {
        curGroup.transcript = curGroup.transcript ? `${curGroup.transcript}\n${content}` : content;
      }
      continue;
    }
    const trOpen = trimmed.match(TRANSCRIPT_OPEN_RE);
    if (trOpen) {
      inTranscript = curQ ? "question" : "group";
      transcriptBuf = trOpen[1].trim() ? [trOpen[1].trim()] : [];
      continue;
    }

    // Group header
    const gm = trimmed.match(GROUP_TAG_RE);
    if (gm || (GROUP_PLAIN_RE.test(trimmed) && !QUESTION_HEADER_RE.test(trimmed) && trimmed.length < 140)) {
      flushQ();
      const title = (gm ? gm[1] : trimmed).trim();
      curGroup = {
        id: `g_${groups.length + 1}`,
        order_index: groups.length + 1,
        title,
        subtitle: "",
        passage_text: "",
        passage_segments: [],
        passage_tables: [],
        question_type_hint: inferTypeHint(title),
        fixed_order: false,
        questions: [],
      };
      groups.push(curGroup);
      continue;
    }

    if (FIXED_GROUP_RE.test(trimmed) && curGroup && !curQ) {
      curGroup.fixed_order = true;
      continue;
    }

    const subm = trimmed.match(SUB_TAG_RE);
    if (subm && curGroup && !curQ) {
      curGroup.subtitle = subm[1].trim();
      continue;
    }

    // Question start
    const qh = parseQuestionHeaderLine(trimmed);
    if (qh) {
      flushQ();
      globalIdx += 1;
      const g = ensureGroup();
      curQ = {
        id: `q_${globalIdx}`,
        global_index: globalIdx,
        display_number: qh.displayNumber,
        cognitive_level: qh.cognitiveLevel,
        points: qh.points,
        type: (g.question_type_hint as QuestionType) || "mcq",
        stem_text: "",
        stem_segments: [],
        stem_tables: [],
        options: [],
        sub_items: [],
        accepted_answers: [],
        explanation_text: "",
        confidence: 1,
        warnings: [],
      };
      if (qh.rest) curStemRawLines.push(qh.rest);
      continue;
    }

    // Inside a question
    if (curQ) {
      const exm = trimmed.match(EXPLANATION_RE);
      if (exm) {
        inExpl = true;
        if (exm[1].trim()) curExplLines.push(exm[1].trim());
        continue;
      }
      if (inExpl) {
        curExplLines.push(trimmed);
        continue;
      }

      if (ESSAY_TAG_RE.test(trimmed)) {
        curQ.type = "essay";
        continue;
      }

      const sam = trimmed.match(SHORT_ANS_RE);
      if (sam && curQ.options.length === 0 && curQ.sub_items.length === 0) {
        curQ.type = "short_answer";
        const vals = sam[1]
          .split(";")
          .map((s) => s.trim())
          .filter(Boolean);
        curQ.accepted_answers = vals;
        continue;
      }

      // True/False sub-items
      if (curQ.options.length === 0) {
        const expTf = curQ.sub_items.length > 0 ? String.fromCharCode("a".charCodeAt(0) + curQ.sub_items.length) : "a";
        const tf = splitInlineTfItems(trimmed, expTf, mediaManifest);
        if (tf && (curQ.sub_items.length > 0 || tf.length >= 2 || curGroup?.question_type_hint === "true_false" || /^[*!]?a\)/.test(trimmed))) {
          curQ.sub_items.push(...tf);
          curQ.type = "true_false";
          continue;
        }
      }

      // MCQ options
      if (curQ.sub_items.length === 0) {
        const expOpt = curQ.options.length > 0 ? String.fromCharCode("A".charCodeAt(0) + curQ.options.length) : "A";
        const opts = splitInlineMcqOptions(trimmed, expOpt, mediaManifest);
        if (opts && (curQ.options.length > 0 || opts.length >= 2 || /^\*?A[\.\)]/.test(trimmed))) {
          curQ.options.push(...opts);
          curQ.type = "mcq";
          continue;
        }
      }

      // Continuation line
      curStemRawLines.push(trimmed);
      continue;
    }

    // Group passage before first question
    if (curGroup) {
      let remaining = trimmed;
      INLINE_TABLE_RE.lastIndex = 0;
      let tm: RegExpExecArray | null;
      while ((tm = INLINE_TABLE_RE.exec(trimmed)) !== null) {
        const tbl = tablesManifest[tm[1]];
        if (tbl) curGroup.passage_tables.push({ ...tbl, table_id: tm[1] });
        remaining = remaining.replace(tm[0], "");
      }
      if (remaining.trim()) {
        curGroup.passage_text = curGroup.passage_text ? `${curGroup.passage_text}\n${remaining.trim()}` : remaining.trim();
        curGroup.passage_segments = parseInlineTokens(curGroup.passage_text, mediaManifest);
      }
    }
  }

  flushTranscript();
  flushQ();
  return groups.filter((g) => g.questions.length > 0 || groups.length === 1);
}

function segmentsToDsl(segs?: ContentSegment[], fallback?: string): string {
  if (!segs || !segs.length) return (fallback || "").trim();
  return segs
    .map((s) => {
      if (s.kind === "text") return s.text || "";
      if (s.kind === "tab") return "  ";
      if (s.kind === "br") return "\n";
      if (s.kind === "math") return `$${(s.latex || s.text || "").trim()}$`;
      if (s.kind === "image") return s.image_id ? `[img:$${s.image_id}$]` : "";
      if (s.kind === "audio" && s.audio_id) {
        const meta: string[] = [];
        if (s.audio_max_plays !== null && s.audio_max_plays !== undefined) {
          meta.push(`max=${s.audio_max_plays}`);
        }
        if (s.audio_title) {
          meta.push(`title=${s.audio_title}`);
        }
        return meta.length > 0
          ? `[audio:$${s.audio_id}$|${meta.join("|")}]`
          : `[audio:$${s.audio_id}$]`;
      }
      return "";
    })
    .join("")
    .trim();
}

export function serializeGroupsToDsl(
  groups: GroupDTO[],
  existingTables: Record<string, RichTable> = {}
): { dsl: string; tablesManifest: Record<string, RichTable> } {
  const lines: string[] = [];
  const tablesManifest: Record<string, RichTable> = { ...existingTables };
  let tblCounter = Object.keys(existingTables).length;

  const regTbl = (tbl: RichTable): string => {
    const tid = tbl.table_id || `tbl_${String(++tblCounter).padStart(3, "0")}`;
    tablesManifest[tid] = { ...tbl, table_id: tid };
    return `[tbl:$${tid}$]`;
  };

  groups.forEach((g, gi) => {
    if (gi > 0) lines.push("");
    lines.push(`[!b:$${g.title || `Nhóm ${gi + 1}`}$]`);
    if (g.fixed_order) lines.push("[!fixed]");
    if (g.subtitle) lines.push(`[!sub:$${g.subtitle}$]`);
    if (g.passage_text || g.passage_segments?.length) {
      lines.push(segmentsToDsl(g.passage_segments, g.passage_text));
    }
    if (g.transcript && g.transcript.trim()) {
      lines.push(`[!transcript:$${g.transcript.trim()}$]`);
    }
    (g.passage_tables || []).forEach((t) => lines.push(regTbl(t)));

    for (const q of g.questions) {
      const pts = q.points != null ? ` (${q.points}đ)` : "";
      const cog = q.cognitive_level ? ` [${q.cognitive_level}]` : "";
      const stem = segmentsToDsl(q.stem_segments, q.stem_text);
      lines.push(`Câu ${q.display_number}:${pts}${cog} ${stem}`.trimEnd());
      (q.stem_tables || []).forEach((t) => lines.push(regTbl(t)));

      if (q.type === "mcq") {
        for (const o of q.options) {
          const star = o.is_correct ? "*" : "";
          lines.push(`  ${star}${o.key}. ${segmentsToDsl(o.segments, o.text)}`.trimEnd());
        }
      } else if (q.type === "true_false") {
        for (const si of q.sub_items) {
          const mark = si.answer === true ? "*" : si.answer === false ? "!" : "";
          lines.push(`  ${mark}${si.key}) ${segmentsToDsl(si.segments, si.text)}`.trimEnd());
        }
      } else if (q.type === "short_answer") {
        lines.push(`  Đáp án: ${(q.accepted_answers || []).join("; ")}`);
      } else {
        lines.push("  [Tự luận]");
      }
      if (q.explanation_text) lines.push(`  Lời giải: ${q.explanation_text}`);
      if (q.transcript && q.transcript.trim()) {
        lines.push(`  [!transcript:$${q.transcript.trim()}$]`);
      }
      lines.push("");
    }
  });

  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return { dsl: lines.join("\n"), tablesManifest };
}

/** Toggle MCQ correct option (*) or True/False sub-item (* = Đúng, ! = Sai) directly inside DSL text. */
export function toggleAnswerInDsl(
  dsl: string,
  targetGlobalIndex: number,
  kind: "mcq" | "true_false",
  key: string,
  tfValue?: boolean
): string {
  const lines = dsl.split("\n");
  let qCount = 0;
  let inTarget = false;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (QUESTION_HEADER_RE.test(trimmed)) {
      qCount += 1;
      inTarget = qCount === targetGlobalIndex;
      continue;
    }
    if (!inTarget) continue;

    if (kind === "mcq") {
      // Replace any option line markers inside this question
      lines[i] = lines[i].replace(/(^|[\s\t])(\*?)([A-H])([\.\)])/g, (full, sp, _star, letter, delim) => {
        if (!/[A-H]/.test(letter)) return full;
        return `${sp}${letter === key ? "*" : ""}${letter}${delim}`;
      });
    } else if (kind === "true_false") {
      const re = new RegExp(`(^|[\\s\\t])([*!]?)(${key})\\)`, "i");
      if (re.test(lines[i])) {
        const mark = tfValue === true ? "*" : tfValue === false ? "!" : "";
        lines[i] = lines[i].replace(re, `$1${mark}$3)`);
      }
    }
  }
  return lines.join("\n");
}

/** Return the line number (1-indexed) of question with given global index in DSL. */
export function findQuestionLineInDsl(dsl: string, targetGlobalIndex: number): number {
  const lines = dsl.split("\n");
  let qCount = 0;
  for (let i = 0; i < lines.length; i++) {
    if (QUESTION_HEADER_RE.test(lines[i].trim())) {
      qCount += 1;
      if (qCount === targetGlobalIndex) return i + 1;
    }
  }
  return 1;
}

/** Extract the raw text block for the question containing 1-indexed line `lineNumber`. */
export function getQuestionSnippetAtLine(dsl: string, lineNumber: number): string {
  const lines = dsl.split("\n");
  const idx = Math.max(0, Math.min(lines.length - 1, lineNumber - 1));
  let start = idx;
  while (start > 0 && !QUESTION_HEADER_RE.test(lines[start].trim()) && !GROUP_TAG_RE.test(lines[start].trim())) {
    start--;
  }
  let end = idx + 1;
  while (end < lines.length && !QUESTION_HEADER_RE.test(lines[end].trim()) && !GROUP_TAG_RE.test(lines[end].trim())) {
    end++;
  }
  return lines.slice(start, end).join("\n").trim();
}

export const DSL_TEMPLATES: { id: string; label: string; content: string }[] = [
  {
    id: "m1",
    label: "Mẫu 1 (MCQ)",
    content: `[!b:$PHẦN I. Trắc nghiệm nhiều lựa chọn:$]
Câu 1: Thủ đô của Việt Nam là gì?
  A. Hải Phòng
  *B. Hà Nội
  C. Đà Nẵng
  D. TP. Hồ Chí Minh
  Lời giải: Hà Nội là thủ đô của nước CHXHCN Việt Nam.`,
  },
  {
    id: "m2",
    label: "Mẫu 2 (Toán LaTeX)",
    content: `[!b:$PHẦN I. Toán học:$]
Câu 1: (0.25đ) Nghiệm của phương trình $x^2 - 4 = 0$ là:
  A. $x = 2$
  B. $x = -2$
  *C. $x = \\pm 2$
  D. Vô nghiệm`,
  },
  {
    id: "m3",
    label: "Mẫu 3 (Trả lời ngắn)",
    content: `[!b:$PHẦN III. Trả lời ngắn:$]
Câu 1: (0.5đ) Tính giá trị biểu thức $2^5 + 3$.
  Đáp án: 35`,
  },
  {
    id: "m4",
    label: "Mẫu 4 (Nhiều đáp án TLN)",
    content: `[!b:$PHẦN III. Điền số thập phân:$]
Câu 1: (0.5đ) Số $\\pi$ làm tròn đến chữ số thập phân thứ hai là?
  Đáp án: 3,14; 3.14`,
  },
  {
    id: "m5",
    label: "Mẫu 5 (Đúng - Sai)",
    content: `[!b:$PHẦN II. Câu trắc nghiệm đúng sai:$]
Câu 1: (1đ) Xét các phát biểu về nước tinh khiết ở áp suất tiêu chuẩn:
  *a) Nước sôi ở $100^\\circ C$.
  !b) Nước đông đặc ở $10^\\circ C$.
  *c) Công thức hoá học là $H_2O$.
  !d) Nước tinh khiết dẫn điện tốt.`,
  },
  {
    id: "m6",
    label: "Mẫu 6 (Tổng hợp)",
    content: `[!b:$PHẦN I. Trắc nghiệm nhiều lựa chọn:$]
Câu 1: (0.25đ) Sự đông đặc là sự chuyển thể từ:
  A. rắn sang khí.
  *B. lỏng sang rắn.
  C. khí sang rắn.
  D. rắn sang lỏng.

[!b:$PHẦN II. Đúng - Sai:$]
Câu 2: (1đ) Xét khí lí tưởng:
  *a) Các phân tử chuyển động hỗn loạn.
  !b) Thể tích riêng bằng hằng số ở mọi nhiệt độ.
  *c) Gây áp suất lên thành bình.
  *d) Có phương trình trạng thái $pV = nRT$.

[!b:$PHẦN III. Trả lời ngắn:$]
Câu 3: (0.5đ) Một cảm biến có $x = 0,8t + 18$. Khi $x = 45$ thì $t$ bằng bao nhiêu?
  Đáp án: 33,75; 33.75`,
  },
  {
    id: "m7",
    label: "Mẫu 7 (Listening)",
    content: `[!b:$PART 1. LISTENING:$]
[!sub:$Listen to the recording and answer questions 1-2.$]
[audio:$aud_u_demo$|max=2]
[!transcript:$Speaker A: Welcome to the city museum tour starting at 9 AM.$]
Câu 1: When does the tour start?
  *A. 9 AM
  B. 10 AM
  C. 11 AM
  D. 12 PM`,
  },
];
