import { readScreenLibrary, changeScreenLibrary } from '../../../data/screener-library.js';
import { invertedConditionPairs } from '../../../domain/screener/custom-conditions.js';
import { FILTER_LABELS, screenerRuntime } from './model.js';

export function installScreenLibrary(ctx) {
  const { documentRef: doc, root, bag } = ctx;
  const get = id => doc.getElementById(id);
  const panel = get('scr-library');
  if (!panel) return;
  const input = get('scr-save-name');
  const list = get('scr-saved-list');
  const note = get('scr-save-note');
  const scope = () => [get('scr-listing-market').value, get('scr-universe-scope').value].join('/');
  const fields = [...Object.keys(FILTER_LABELS), 'scr-flow'];
  const error = e => {
    note.textContent = e.message === 'duplicate' ? '같은 이름이 있습니다. 다른 이름을 입력해 주세요.' : '브라우저 저장 공간을 확인해 주세요. 기존 조건은 변경하지 않았습니다.';
  };
  const load = name => {
    const item = readScreenLibrary(root).find(entry => entry.name === name);
    if (!item) { refresh(); return; }
    if (scope() !== item.scope) {
      note.textContent = '시장과 종목 범위를 ' + scopeName(item.scope) + '으로 바꾼 뒤 불러오세요.';
      return;
    }
    const values = fields.map(key => [get(key), item.fields[key]]);
    if (values.some(([node,value]) => !node || (node.type === 'checkbox' ? typeof value !== 'boolean' :
      typeof value !== 'string' || (node.options && !Array.from(node.options).some(o => o.value === value))))) {
      note.textContent = '현재 목록에 없는 조건이 있어 불러오지 않았습니다.';
      return;
    }
    ++ctx.runGeneration;
    ctx.activeResult = ctx.activeRows = ctx.activePreview = ctx.activePreviewKey = null;
    ctx.themeScope = null;
    ctx.activeDefinition = item.definition;
    ctx.activeScreenId = item.definition.screenId;
    ctx.visibleLimit.value = 12;
    screenerRuntime.customPanel?.resetDraft?.();
    for (const [node,value] of values) {
      if (node.type === 'checkbox') node.checked = value;
      else node.value = value;
    }
    get('scr-custom-conditions').value = JSON.stringify(item.definition.customConditions || []);
    ctx.renderWorkbench();
    ctx.renderNow();
    note.textContent = name + ' · 현재 자료에 적용했습니다.';
  };
  const scopeName = value => (value.startsWith('KR/') ? '한국' : '미국') + (value.endsWith('/extended') ? ' 확장' : ' 기본');
  const refresh = () => {
    list.replaceChildren();
    try {
      for (const item of readScreenLibrary(root)) {
        const row = doc.createElement('div');
        row.className = 'scr-custom-row';
        const use = doc.createElement('button');
        const remove = doc.createElement('button');
        for (const button of [use,remove]) { button.type = 'button'; button.className = 'aio-btn-table'; }
        use.textContent = item.name + ' · ' + scopeName(item.scope);
        use.addEventListener('click', () => { try { load(item.name); } catch (e) { error(e); } });
        remove.textContent = '삭제';
        remove.setAttribute('aria-label',item.name + ' 삭제');
        remove.addEventListener('click', () => {
          if (!remove.dataset.confirm) {
            remove.dataset.confirm = 'yes';
            remove.textContent = '삭제 확인';
            remove.setAttribute('aria-label',item.name + ' 삭제 확인');
            return;
          }
          try {
            changeScreenLibrary(root,item.name,null);
            refresh();
            note.textContent = item.name + ' 삭제됨';
            input.focus();
          } catch (e) { error(e); }
        });
        row.append(use,remove);
        list.append(row);
      }
      note.textContent = '이 브라우저에 조건과 표 필터를 저장합니다.';
    } catch (e) { error(e); }
  };
  ctx.saveCurrentScreen = () => {
    const name = input.value.trim();
    if (!name) { input.focus(); note.textContent = '저장할 조건의 이름을 입력해 주세요.'; return; }
    if (ctx.themeScope) { note.textContent = '테마 범위를 해제한 뒤 저장해 주세요.'; return; }
    if (get('scr-custom-text')?.value.trim()) { note.textContent = '작성 중인 문장을 먼저 적용해 주세요.'; return; }
    const definition = ctx.buildVisualDefinition();
    if (!definition || invertedConditionPairs(definition.customConditions || []).length ||
        ['scr-rsi-min','scr-rsi-max'].some(id => !get(id).validity.valid || get(id).getAttribute('aria-invalid') === 'true')) {
      note.textContent = '조건 범위를 확인해 주세요.'; return;
    }
    const values = Object.fromEntries(fields.map(id => {
      const field = get(id);
      return [id, field.type === 'checkbox' ? field.checked : field.value];
    }));
    try {
      changeScreenLibrary(root,name,{ definition, fields:values, scope:scope() });
      input.value = '';
      refresh();
      note.textContent = name + ' 저장됨';
    } catch (e) { error(e); }
  };
  const enter = event => {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    ctx.saveCurrentScreen();
  };
  input.addEventListener('keydown',enter);
  panel.addEventListener('toggle',refresh);
  if (panel.open) refresh();
  bag.add(() => {
    input.removeEventListener('keydown',enter);
    panel.removeEventListener('toggle',refresh);
    list.replaceChildren();
  });
}
