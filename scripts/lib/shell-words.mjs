// Splits a shell command into simple commands and words, enough to see which
// programs run. It expands nothing: a word with a variable is `dynamic`.
// Flavours: posix, powershell, cmd.

/**
 * Returns items in order: { type: "command", words, after, heredoc } and
 * { type: "open" | "close" } around subshells. Each word is
 * { text, quoted, dynamic }; `after` is the operator before the command.
 * Throws when a quote or bracket is not closed.
 */
export function parseShell(source, flavour = "posix") {
  const posix = flavour === "posix";
  const powershell = flavour === "powershell";
  const escape = { posix: "\\", powershell: "`", cmd: "^" }[flavour];
  let at = 0;

  const closing = (text, from) => {
    const end = source.indexOf(text, from);
    if (end < 0) throw new Error(`missing ${text.trim()}`);
    return end;
  };

  function list(closer) {
    const items = [];
    let command = null;
    let word = null;
    let after = "";
    let skipNext = false;
    let heredocs = [];

    const current = () => (command ??= { type: "command", words: [], after });
    const open = () => (word ??= { text: "", quoted: false, dynamic: false });
    const endWord = () => {
      if (word && !skipNext) current().words.push(word);
      if (word) skipNext = false;
      word = null;
    };
    const endCommand = (operator) => {
      endWord();
      if (command) items.push(command);
      command = null;
      skipNext = false;
      after = operator;
    };
    const substitution = () => {
      items.push({ type: "open" }, ...list(")"), { type: "close" });
      Object.assign(open(), { text: `${word.text}$()`, dynamic: true });
    };
    const backticks = () => {
      const end = closing("`", at + 1);
      items.push({ type: "open" }, ...parseShell(source.slice(at + 1, end), flavour), { type: "close" });
      Object.assign(open(), { text: `${word.text}$()`, dynamic: true });
      at = end + 1;
    };
    const doubleQuoted = () => {
      open().quoted = true;
      for (at += 1; ; ) {
        const char = source[at];
        if (char === undefined) throw new Error("missing \"");
        if (char === "\"") {
          if (powershell && source[at + 1] === "\"") at += 1;
          else break;
        }
        if (char === escape && (!posix || /[$`"\\\n]/.test(source[at + 1] ?? ""))) {
          word.text += source[at + 1] ?? "";
          at += 2;
        } else if (flavour !== "cmd" && char === "$" && source[at + 1] === "(") {
          at += 2;
          substitution();
        } else if (posix && char === "`") {
          backticks();
        } else {
          if (flavour === "cmd" ? char === "%" : char === "$" && /[\w{]/.test(source[at + 1] ?? "")) word.dynamic = true;
          word.text += char;
          at += 1;
        }
      }
      at += 1;
    };
    const readHeredocs = () => {
      for (const { command: owner, delimiter } of heredocs) {
        const lines = [];
        for (;;) {
          if (at >= source.length) throw new Error(`missing ${delimiter}`);
          const end = source.indexOf("\n", at);
          const line = source.slice(at, end < 0 ? source.length : end).replace(/\r$/, "");
          at = end < 0 ? source.length : end + 1;
          if (line.trim() === delimiter) break;
          lines.push(line);
        }
        owner.heredoc = lines.join("\n");
      }
      heredocs = [];
    };

    while (at < source.length) {
      const char = source[at];
      const next = source[at + 1];
      if (char === "\n") {
        endCommand("\n");
        at += 1;
        readHeredocs();
      } else if (/\s/.test(char)) {
        endWord();
        at += 1;
      } else if (char === escape) {
        // An escaped line break continues the line.
        const lineBreak = source.slice(at + 1).match(/^\r?\n/)?.[0];
        if (!lineBreak) open().text += next ?? "";
        at += 1 + (lineBreak?.length ?? 1);
      } else if (powershell && char === "@" && /^@(['"])[ \t]*\r?\n/.test(source.slice(at, at + 40))) {
        open().quoted = true;
        const end = closing(`\n${next}@`, at + 2);
        word.text += source.slice(source.indexOf("\n", at) + 1, end);
        at = end + 3;
      } else if (char === "'" && flavour !== "cmd") {
        open().quoted = true;
        for (;;) {
          const end = closing("'", at + 1);
          word.text += source.slice(at + 1, end);
          at = end + 1;
          if (!powershell || source[at] !== "'") break;
          word.text += "'";
        }
      } else if (char === "\"") {
        doubleQuoted();
      } else if (flavour !== "cmd" && (char === "$" || (powershell && char === "@")) && next === "(") {
        at += 2;
        substitution();
      } else if (posix && char === "`") {
        backticks();
      } else if (powershell && char === "<" && next === "#") {
        at = closing("#>", at) + 2;
      } else if (char === "#" && !word && flavour !== "cmd") {
        const end = source.indexOf("\n", at);
        at = end < 0 ? source.length : end;
      } else if (posix && /^<<-?[ \t]*(\\?\w+|'[^'\n]+'|"[^"\n]+")/.test(source.slice(at)) && source[at + 2] !== "<") {
        const [text, delimiter] = source.slice(at).match(/^<<-?[ \t]*(\\?\w+|'[^'\n]+'|"[^"\n]+")/);
        endWord();
        heredocs.push({ command: current(), delimiter: delimiter.replace(/^['"\\]|['"]$/g, "") });
        at += text.length;
      } else if (char === ">" || char === "<") {
        if (word && /^(\d|\*)$/.test(word.text)) word = null;
        endWord();
        at += source.slice(at).match(/^[<>]+[&|]?/)[0].length;
        skipNext = true;
      } else if (posix && char === "&" && next === ">") {
        at += 1;
      } else if (/[;&|]/.test(char)) {
        const operator = next === char && char !== ";" ? char + char : char;
        endCommand(operator);
        at += operator.length;
      } else if (char === "(") {
        endCommand("(");
        at += 1;
        items.push({ type: "open" }, ...list(")"), { type: "close" });
      } else if (char === ")") {
        endCommand(")");
        at += 1;
        if (closer) return items;
      } else if (flavour !== "cmd" && char === "$" && next === "{") {
        const end = closing("}", at);
        Object.assign(open(), { text: word.text + source.slice(at, end + 1), dynamic: true });
        at = end + 1;
      } else if (/[{}]/.test(char) && (powershell || (posix && !word && /^[\s;)]?$/.test(next ?? "")))) {
        endCommand(char);
        at += 1;
      } else {
        open();
        if (flavour === "cmd" ? char === "%" : char === "$") word.dynamic = true;
        word.text += char;
        at += 1;
      }
    }
    endCommand("");
    if (heredocs.length) throw new Error(`missing ${heredocs[0].delimiter}`);
    if (closer) throw new Error(`missing ${closer}`);
    return items;
  }

  return list(null);
}
