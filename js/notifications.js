(() => {
    const list = document.getElementById('notifications-list');
    if (!list) return;
    const entries = [...list.querySelectorAll('[data-notification]:not([hidden])')];
    const dateOf = entry => Date.parse(entry.querySelector('time')?.dateTime || '') || 0;
    entries.sort((a,b) => dateOf(b)-dateOf(a));
    for (const entry of entries) list.append(entry);
    document.getElementById('notifications-empty').hidden=entries.length>0;
    if (entries.length) {
        const badge=document.createElement('span');badge.className='notification-latest';badge.textContent='Latest';
        entries[0].querySelector('.notification-meta')?.append(badge);
    }
})();
