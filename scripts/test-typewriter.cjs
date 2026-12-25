// Checks of the typewriter engine (src/engine/typewriter.ts): the one piece of
// logic where a regression silently eats the writer's words. Run: npm test
// (the npm script bundles the TS module into node_modules/.tmp first).
const { applyInput, makeInitialState } = require('../node_modules/.tmp/typewriter.cjs');

// Mirror of what useKeyCapture does with the real <textarea>
function makeField(backspaceMode) {
  let state = makeInitialState();
  let field = '';
  let words = [];
  let t = 1000;

  const commit = (newFieldValue) => {
    t += 50;
    const r = applyInput(state, newFieldValue, backspaceMode, t);
    field = r.fieldText !== null ? r.fieldText : newFieldValue;
    if (r.next) {
      state = r.next;
      if (r.wordsAdded > 0) for (let i = 0; i < r.wordsAdded; i++) words.push(t);
      else if (r.wordsAdded < 0) words.splice(words.length + r.wordsAdded, -r.wordsAdded);
    }
  };

  return {
    type: (s) => { for (const ch of s) commit(field + ch); },     // key by key
    paste: (s) => { commit(field + s); },                          // all at once
    replace: (s) => { commit(s); },                                // select-all + retype
    backspace: (n = 1) => { for (let i = 0; i < n; i++) commit(field.slice(0, -1)); },
    get state() { return state; },
    get field() { return field; },
    get words() { return words.length; },
    get allText() {
      return [...state.paragraphs, ...state.pendingSentences, state.currentLine]
        .filter(s => s.trim()).join(' | ');
    }
  };
}

let failures = 0;
const check = (name, actual, expected) => {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) { failures++; console.log(`FAIL ${name}\n  expected ${e}\n  actual   ${a}`); }
  else console.log(`ok   ${name}`);
};

// 1. Key-by-key typing keeps every character
let f = makeField('disabled');
f.type('Hola mundo');
check('typing char by char', f.state.currentLine, 'Hola mundo');

// 2. Multi-char arrival (paste / IME / autocomplete) is not truncated
f = makeField('disabled');
f.paste('Un párrafo entero pegado de golpe');
check('paste in one event', f.state.currentLine, 'Un párrafo entero pegado de golpe');

// 3. Fast typing simulated as 3-char bursts
f = makeField('disabled');
const burst = 'abcdefghij';
for (let i = 0; i < burst.length; i += 3) f.paste(burst.slice(i, i + 3));
check('3-char bursts', f.state.currentLine, 'abcdefghij');

// 4. A period closes the sentence and the field follows
f = makeField('disabled');
f.type('Primera frase. Segunda');
check('sentence closed', f.state.pendingSentences, ['Primera frase.']);
check('active line after split', f.state.currentLine, ' Segunda');
check('field synced to active line', f.field, ' Segunda');

// 5. Newline closes the paragraph
f = makeField('disabled');
f.type('Frase una. Frase dos.\nNueva');
check('paragraph closed', f.state.paragraphs, ['Frase una. Frase dos.']);
check('pending cleared', f.state.pendingSentences, []);
check('line after newline', f.state.currentLine, 'Nueva');

// 6. Pasted multi-paragraph text is split correctly
f = makeField('disabled');
f.paste('Uno dos.\nTres cuatro.\nCinco');
check('pasted paragraphs', f.state.paragraphs, ['Uno dos.', 'Tres cuatro.']);
check('pasted remainder', f.state.currentLine, 'Cinco');

// 7. Backspace disabled: the field is reverted
f = makeField('disabled');
f.type('palabra');
f.backspace(3);
check('backspace disabled keeps text', f.state.currentLine, 'palabra');
check('backspace disabled keeps field', f.field, 'palabra');

// 8. within-word: deletes inside the word, stops at the space
f = makeField('within-word');
f.type('hola mundo');
f.backspace(5);                       // "mundo" away, leaves "hola "
check('within-word deletes the word', f.state.currentLine, 'hola ');
f.backspace(1);                       // the space must not go
check('within-word stops at the space', f.state.currentLine, 'hola ');

// 9. Word count tracks the real words, including after deletion
f = makeField('within-word');
f.type('uno dos tres');
check('words counted', f.words, 3);
f.backspace(4);                       // "tres" away
check('words after deleting one', f.words, 2);

// 10. Accumulated count survives splits (what the HUD and the WPM use)
f = makeField('disabled');
f.type('Una frase de cinco palabras. Y otra mas\nFinal aqui');
const total = f.state.accumulatedWordCount +
  f.state.currentLine.trim().split(/\s+/).filter(w => w).length;
check('total words across splits', total, 10);
check('nothing lost', f.allText, 'Una frase de cinco palabras. Y otra mas | Final aqui');

// 11. within-word never swallows a whole line via select-all + retype
f = makeField('within-word');
f.type('una linea entera escrita');
f.replace('X');                        // select everything, type one letter
check('select-all replace is rejected', f.state.currentLine, 'una linea entera escrita');
check('select-all replace reverts the field', f.field, 'una linea entera escrita');

// 12. A dot between digits is not a full stop ("3. 5" in the saved text)
f = makeField('disabled');
f.type('Cuesta 3.5 euros y sigo');
check('decimal not split', f.state.pendingSentences, []);
check('decimal intact', f.state.currentLine, 'Cuesta 3.5 euros y sigo');

// 13. An abbreviation does split, but rejoins into the paragraph unchanged
f = makeField('disabled');
f.type('Vino el Sr. Garcia a casa\n');
check('abbreviation rejoins intact', f.state.paragraphs, ['Vino el Sr. Garcia a casa']);

// 14. An ellipsis counts as one terminator
f = makeField('disabled');
f.type('Dudaba... y luego escribio');
check('ellipsis as one terminator', f.state.pendingSentences, ['Dudaba...']);
check('ellipsis remainder', f.state.currentLine, ' y luego escribio');

console.log(failures ? `\n${failures} FAILURES` : '\nall green');
process.exit(failures ? 1 : 0);
