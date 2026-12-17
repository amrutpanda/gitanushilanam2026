// A quiz answer stores one tile number per destination. Zero means an empty slot.
window.quizTiles = (() => {
    const words = {
        en: {
            sequence: 'Sequence', match: 'Matching', reset: 'Reset', order: 'Your sequence', bank: 'Available tiles',
            terms: 'Sanskrit words', meanings: 'Meanings', remove: 'Remove', place: 'Place here', placed: 'Placed',
            arrange: 'Drag each tile to a slot from 1 to 8, or tap a tile and then a slot. Move tiles to change the order.',
            pair: 'Drag a meaning onto a word, or tap the meaning and then the word. Leave unmatched words and meanings unused.',
            selected: 'Selected', cleared: 'All tiles returned.', empty: 'Empty', position: 'Position'
        },
        hi: {
            sequence: 'सही क्रम', match: 'मिलान', reset: 'फिर से करें', order: 'आपका क्रम', bank: 'उपलब्ध टाइलें',
            terms: 'संस्कृत शब्द', meanings: 'अर्थ', remove: 'हटाएँ', place: 'यहाँ रखें', placed: 'रख दिया',
            arrange: 'टाइल को खींचकर सही क्रमांक पर रखें या पहले टाइल और फिर क्रमांक पर टैप करें। 1 से शुरू करें। क्रम बदलने के लिए टाइल को दूसरी जगह ले जाएँ।',
            pair: 'अर्थ को खींचकर सही शब्द पर रखें या पहले अर्थ और फिर शब्द पर टैप करें। जिनका मिलान न हो, उन्हें खाली छोड़ दें।',
            selected: 'चुना गया', cleared: 'सभी टाइलें वापस रख दी गई हैं।', empty: 'खाली', position: 'क्रमांक'
        }
    };
    function valid(answer, count) {
        return Array.isArray(answer) && answer.length === count &&
            answer.every((id, i) => Number.isInteger(id) && id >= 0 && id <= count && (!id || answer.indexOf(id) === i));
    }
    function move(slots, id, target) {
        const next = slots.slice(), from = slots.indexOf(id);
        if (from !== -1) next[from] = target === -1 ? 0 : slots[target];
        if (target !== -1) next[target] = id;
        return next;
    }
    function mount(group, q, language, answer, save) {
        const copy = words[language], match = q.kind === 'match';
        const blank = () => Array(q.tiles.length).fill(0);
        let slots = answer || blank(), selected = 0, drag = null, ignoreClick = false;
        function add(parent, tag, cls, text) {
            const el = document.createElement(tag);
            el.className = cls;
            if (tag === 'button') el.type = 'button';
            if (text) el.textContent = text;
            parent.append(el);
            return el;
        }
        const root = add(group, 'div', 'tile-board ' + (match ? 'tile-match' : 'tile-sequence'));
        const help = add(root, 'p', 'tile-help', q.helpText || (match ? copy.pair : copy.arrange));
        help.id = 'tileHelp';
        root.setAttribute('role', 'group');
        root.setAttribute('aria-describedby', help.id);
        const heads = add(root, 'div', 'tile-heads');
        add(heads, 'span', '', q.termsLabel && match ? q.termsLabel : match ? copy.terms : copy.order);
        const right = add(heads, 'div', '');
        add(right, 'span', '', q.tilesLabel || (match ? copy.meanings : copy.bank));
        const reset = add(right, 'button', 'tile-reset', copy.reset);
        const grid = add(root, 'div', 'tile-grid');
        const live = add(root, 'span', 'tile-live');
        live.setAttribute('role','status');
        const name = id => q.tiles[id - 1];
        const destination = i => match ? q.terms[i] : copy.position + ' ' + (i + 1);

        function select(id) {
            selected = id === selected ? 0 : id;
            root.classList.toggle('has-choice', !!selected);
            for (const button of grid.querySelectorAll('[data-tile]')) {
                button.setAttribute('aria-pressed', String(Number(button.dataset.tile) === selected));
            }
            live.textContent = selected ? copy.selected + ' · ' + name(selected) : '';
        }
        function apply(next, focus, message) {
            if (!save(next.some(Boolean) ? next : 0)) return;
            slots = next;
            selected = 0;
            draw();
            focus()?.focus({ preventScroll: true });
            live.textContent = message;
        }
        function put(id, index) {
            const focus = () => grid.querySelector(index < 0 ? '[data-tile="' + id + '"]' : '[data-slot="' + index + '"]');
            apply(move(slots, id, index), focus, (index < 0 ? copy.remove : destination(index)) + ' · ' + name(id));
        }
        reset.onclick = () => apply(blank(), () => reset, copy.cleared);
        function tile(button, id) {
            button.dataset.tile = id;
            button.setAttribute('aria-pressed','false');
            const grip = add(button, 'span', 'tile-grip');
            grip.setAttribute('aria-hidden', 'true');
            add(button, 'span', 'tile-text', name(id));
        }
        function draw() {
            grid.replaceChildren();
            root.classList.remove('has-choice');
            for (const [i,id] of slots.entries()) {
                const box = add(grid,'div','tile-box' + (id ? ' is-filled' : ''));
                const slot = add(box,'button','tile-slot');
                slot.dataset.slot = i;
                slot.setAttribute('aria-label', destination(i) + ', ' + (id ? name(id) : copy.empty));
                add(slot,'span',match ? 'tile-term' : 'tile-number', match ? q.terms[i] : String(i + 1));
                if (id) {
                    tile(slot,id);
                    const remove = add(box,'button','tile-remove','×');
                    remove.setAttribute('aria-label',copy.remove + ' ' + name(id));
                    remove.dataset.remove = id;
                } else {
                    add(slot,'span','tile-placeholder',match ? copy.place : '+');
                }
                const n = i + 1;
                if (slots.includes(n)) {
                    const used = add(grid,'div','tile-used',copy.placed + ' · ' + destination(slots.indexOf(n)));
                    used.setAttribute('aria-hidden','true');
                } else {
                    const option = add(grid,'button','tile-option');
                    tile(option,n);
                }
            }
        }
        function activate(button) {
            const { tile, slot, remove } = button.dataset;
            if (remove) put(+remove, -1);
            else if (selected && slot !== undefined && selected !== +tile) put(selected, +slot);
            else if (tile) select(+tile);
        }
        grid.addEventListener('click', event => {
            if (ignoreClick && event.detail) return;
            const button = event.target.closest('button');
            if (button) activate(button);
        });
        // Pointer capture keeps the interaction on this board for touch, pen and mouse.
        function hit(x, y) {
            const el = document.elementFromPoint(x, y)?.closest('.tile-box, .tile-option, .tile-used');
            return el && grid.contains(el) ? el : null;
        }
        function clearDrag() {
            if (!drag) return;
            drag.ghost?.remove();
            drag.target?.classList.remove('tile-over');
            drag.source.classList.remove('tile-moving');
            drag = null;
        }
        grid.addEventListener('pointerdown', e => {
            if (e.button !== 0 || !e.isPrimary) return;
            ignoreClick = false;
            const source = e.target.closest('[data-tile]');
            if (!source) return;
            drag = { source, id: +source.dataset.tile, pointer: e.pointerId, x: e.clientX, y: e.clientY };
            source.setPointerCapture(e.pointerId);
        });
        grid.addEventListener('pointermove', e => {
            if (!drag || drag.pointer !== e.pointerId) return;
            if (!drag.ghost) {
                if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
                select(0);
                ignoreClick = true;
                drag.ghost = add(root,'div','tile-ghost',name(drag.id));
                drag.ghost.setAttribute('aria-hidden','true');
                drag.ghost.style.width = drag.source.offsetWidth + 'px';
                drag.source.classList.add('tile-moving');
            }
            drag.ghost.style.left = e.clientX + 'px';
            drag.ghost.style.top = e.clientY + 'px';
            const scroll = root.closest('.practice-scroll');
            const rect = scroll.getBoundingClientRect();
            if (e.clientY < rect.top + 30) scroll.scrollTop -= 12;
            if (e.clientY > rect.bottom - 30) scroll.scrollTop += 12;
            drag.target?.classList.remove('tile-over');
            drag.target = hit(e.clientX,e.clientY);
            if (drag.target?.classList.contains('tile-box')) drag.target.classList.add('tile-over');
        });
        grid.addEventListener('pointerup', e => {
            // Some mobile browsers suppress the next click after a drag.
            // Handle touch taps once, ignoring any synthesized click.
            if (e.pointerType === 'touch' && e.isPrimary && !drag?.ghost) {
                const button = e.target.closest('button');
                clearDrag();
                ignoreClick = true;
                if (button?.contains(document.elementFromPoint(e.clientX, e.clientY))) activate(button);
                return;
            }
            if (!drag || drag.pointer !== e.pointerId) return;
            const { id, ghost } = drag, target = hit(e.clientX, e.clientY);
            clearDrag();
            if (!ghost || !target) return;
            const slot = target.querySelector('[data-slot]');
            if (slot) put(id, +slot.dataset.slot);
            else if (slots.includes(id)) put(id,-1);
        });
        for (const event of ['pointercancel','lostpointercapture']) grid.addEventListener(event, clearDrag);
        draw();
    }
    return { valid, move, mount, label: (language,kind) => words[language][kind] };
})();
