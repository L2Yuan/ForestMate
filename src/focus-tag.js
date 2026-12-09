export function focusTag(button, popup) {
  const form = popup.querySelector("form");
  const input = form.elements.tag;
  button.after(form);
  form.className = "tagEdit";
  form.querySelector("button").hidden = true;
  input.onblur = () => {
    if (input.value.trim()) select(input.value.trim());
    form.hidden = true;
    button.hidden = false;
  };
  input.onkeydown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      input.value = "";
      input.blur();
    }
  };
  let tag = "学习";
  function select(value) {
    tag = value;
    button.querySelector("span").textContent = value;
    button.setAttribute("aria-label", "专注标签，" + value);
    button.title = value;
    for (const option of popup.querySelectorAll("[data-tag]")) {
      option.setAttribute("aria-pressed", String(option.dataset.tag === value));
    }
  }
  function position() {
    if (!popup.matches(":popover-open")) return;
    const r = button.getBoundingClientRect();
    popup.style.width = r.width + "px";
    popup.style.left =
      Math.max(8, Math.min(r.left, innerWidth - popup.offsetWidth - 8)) + "px";
    popup.style.top =
      (r.bottom + popup.offsetHeight + 6 <= innerHeight
        ? r.bottom + 4
        : Math.max(4, r.top - popup.offsetHeight - 4)) + "px";
  }
  popup.addEventListener("toggle", () => {
    const open = popup.matches(":popover-open");
    button.setAttribute("aria-expanded", String(open));
    if (open) position();
  });
  popup.addEventListener("beforetoggle", (e) => {
    if (e.newState === "open") {
      form.hidden = true;
      input.setCustomValidity("");
    }
  });
  popup.addEventListener("click", (e) => {
    const option = e.target.closest("[data-tag]");
    if (!option) return;
    if (option.dataset.tag) {
      select(option.dataset.tag);
      popup.hidePopover();
      button.focus({ preventScroll: true });
    } else {
      popup.hidePopover();
      button.hidden = true;
      form.hidden = false;
      input.value = [...popup.querySelectorAll("[data-tag]")].some(
        (b) => b.dataset.tag === tag,
      )
        ? ""
        : tag;
      position();
      input.focus({ preventScroll: true });
      input.select();
    }
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const value = input.value.trim();
    if (!value) {
      input.setCustomValidity("请输入标签名。");
      input.reportValidity();
      return;
    }
    select(value);
    input.blur();
    button.focus({ preventScroll: true });
  });
  input.addEventListener("input", () => input.setCustomValidity(""));
  window.addEventListener("resize", position);
  button.closest(".detail-scroll").addEventListener("scroll", position);
  select(tag);
  return {
    get value() {
      return tag;
    },
    reset() {
      select("学习");
      popup.hidePopover();
    },
  };
}
