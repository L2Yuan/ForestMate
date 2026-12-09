import {dateLabel} from "./display-date.js";
import {calendar} from './controls.js';
export function datePicker(input, trigger, clear) {
  const caption = trigger.querySelector('[data-date-label]');
  const emptyLabel = caption.textContent;
  function sync() {
    const value = input.value;
    if (value) {

      const weekday = '日一二三四五六'[new Date(value + 'T00:00:00Z').getUTCDay()];
      caption.textContent = dateLabel(value) + '，周' + weekday + ' 到期';
    } else {
      caption.textContent = emptyLabel;
    }
    clear.hidden = !value;
  }
  trigger.hidden=false;input.hidden=true;trigger.onclick=()=>calendar(input);
  clear.onclick = () => {
    input.value = '';
    input.dispatchEvent(new Event('change', {bubbles:true}));
    (trigger.hidden ? input : trigger).focus({preventScroll:true});
  };
  input.addEventListener('input', sync);
  input.addEventListener('change', sync);
  sync();
  return sync;
}

// Keep a draft per field so a background refresh or a slow save preserves typing.
export function taskFields(dialog, persist) {
  const fields = Array.from(dialog.querySelectorAll('[data-task-field]'), group => {
    const input = group.querySelector('input, textarea');
    return {key:group.dataset.taskField, input, error:group.querySelector('[role=status]'), saved:'', dirty:false, pending:null};
  });
  let taskId = null;
  const syncDue = datePicker(dialog.querySelector('#detail-due'), dialog.querySelector('#detail-pick-date'), dialog.querySelector('#detail-clear-date'));

  function feedback(field, message) {
    field.error.textContent = message;
    field.input.setAttribute('aria-invalid', String(Boolean(message)));
  }
  async function save(field) {
    if (field.pending) {
      if (!await field.pending) return false;
      return save(field);
    }
    if (!field.dirty) return true;
    const id = taskId;
    const value = field.input.value.trim();
    if (field.key === 'title' && !value) {
      feedback(field, '请输入任务名称。');
      return false;
    }
    if (field.key === 'due' && field.input.validity.badInput) {
      feedback(field, '请填写完整日期。');
      return false;
    }
    if (value === field.saved) {
      field.dirty = false;
      field.input.value = value;
      feedback(field, '');
      return true;
    }
    const draft = field.input.value;
    field.pending = (async () => {
      try {
        await persist(id, field.key, value);
        if (taskId === id) {
          field.saved = value;
          field.dirty = field.input.value !== draft;
          if (!field.dirty) field.input.value = value;
          feedback(field, '');
        }
        return true;
      } catch (error) {
        if (taskId === id) feedback(field, error.message || '未能保存，请重试。');
        return false;
      } finally {
        if (taskId === id) field.pending = null;
      }
    })();
    return field.pending;
  }
  for (const field of fields) {
    const {input,key} = field;
    input.addEventListener('input', () => { field.dirty = true; feedback(field, ''); });
    input.addEventListener('blur', () => { void save(field); });
    if (key === 'due') {
      input.addEventListener('change', () => { field.dirty = true; void save(field); });
    }
    input.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        input.value = field.saved; if (key === 'due') syncDue(); field.dirty = false; feedback(field, ''); input.blur();
      } else if (e.key === 'Enter' && (key !== 'note' || e.ctrlKey || e.metaKey)) {
        e.preventDefault(); input.blur();
      }
    });
  }
  return {
    render(task) {
      const changed = taskId !== task.id;
      taskId = task.id;
      for (const field of fields) {
        if (changed) {
          field.dirty = false; field.pending = null; feedback(field, '');
        }
        if (!field.dirty && !field.pending) {
          field.saved = task[field.key] || '';
          if (field.input.value !== field.saved) field.input.value = field.saved;
        }
      }
      syncDue();
    },
    clear() { taskId = null; },
    async flush() {
      for (const field of fields) {
        if (!await save(field)) { field.input.focus(); return false; }
      }
      return true;
    }
  };
}
