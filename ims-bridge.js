* IMS GitHub Pages Shared Bridge (ims-bridge.js)
 * Include in every child form inside /forms/:
 *   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
 *   <script src="../ims-bridge.js"></script>
 */
(function () {
  const qs = new URLSearchParams(window.location.search);

  let shared = {};
  try {
    shared = JSON.parse(sessionStorage.getItem('ims_shared_session_v1') || '{}');
  } catch (_) {}

  const perms = {
    canAdd: qs.has('canAdd') ? qs.get('canAdd') === '1' : !!(shared.activePerms?.canAdd ?? true),
    canEdit: qs.has('canEdit') ? qs.get('canEdit') === '1' : !!(shared.activePerms?.canEdit ?? true),
    canView: qs.has('canView') ? qs.get('canView') === '1' : !!(shared.activePerms?.canView ?? true),
    canDelete: qs.has('canDelete') ? qs.get('canDelete') === '1' : !!(shared.activePerms?.canDelete ?? true),
    canPrint: qs.has('canPrint') ? qs.get('canPrint') === '1' : !!(shared.activePerms?.canPrint ?? true)
  };

  window.imsCloudConfig = shared.cloudConfig || null;
  window.imsUser = shared.user || { email: qs.get('userEmail') || '' };
  window.imsInstitute = shared.institute || null;
  window.imsPerms = perms;

  window.imsCan = function (action) {
    const a = String(action || '').toLowerCase();
    if (a === 'add') return !!window.imsPerms.canAdd;
    if (a === 'edit') return !!window.imsPerms.canEdit;
    if (a === 'view') return !!window.imsPerms.canView;
    if (a === 'delete') return !!window.imsPerms.canDelete;
    if (a === 'print') return !!window.imsPerms.canPrint;
    return false;
  };

  // Global Activity Logger for all child forms -> writes directly to public.ims_user_logs
  window.imsLogActivity = async function (moduleName, actionType, recordRef, details) {
    const u = window.imsUser || {};
    const ua = navigator.userAgent || '';
    const browser = ua.includes('Edg/') ? 'Edge' : ua.includes('Chrome/') ? 'Chrome' : ua.includes('Firefox/') ? 'Firefox' : 'Browser';
    const device = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : 'Desktop';

    if (window.imsSupabase && u.email) {
      try {
        await window.imsSupabase.from('ims_user_logs').insert({
          user_id: u.id || null,
          user_name: u.name || null,
          user_email: u.email,
          user_role: u.role || null,
          module_name: moduleName || document.title || 'Form',
          action_type: actionType || 'ACTION',
          record_ref: recordRef ? String(recordRef) : null,
          details: details ? String(details) : null,
          browser_info: browser,
          device_info: device
        });
        return;
      } catch (_) {}
    }

    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({
          type: 'IMS_LOG_ACTIVITY',
          moduleName, actionType, recordRef, details
        }, '*');
      } catch (_) {}
    }
  };

  function initChildSupabase(cfg) {
    if (!cfg || !cfg.storage_url || !cfg.api_key || !window.supabase) return;
    window.imsCloudConfig = cfg;
    window.imsSupabase = window.supabase.createClient(
      String(cfg.storage_url).trim().replace(/\/+$/, ''),
      String(cfg.api_key).trim()
    );
  }

  window.imsResolveStorageImg = function (val, configColKey, fallbackBucket) {
    if (!val) return '';
    const s = String(val).trim();
    if (!s || s.startsWith('data:image') || /^https?:\/\//i.test(s)) return s;
    const cfg = window.imsCloudConfig || {};
    const baseVal = cfg[configColKey] ? String(cfg[configColKey]).trim() : fallbackBucket;
    const cleanPath = s.replace(/^\/+/, '').split('/').map(p => encodeURIComponent(p)).join('/');
    if (/^https?:\/\//i.test(baseVal)) return `${baseVal.replace(/\/+$/, '')}/${cleanPath}`;
    const origin = (cfg.storage_url || '').replace(/\/+$/, '');
    return `${origin}/storage/v1/object/public/${encodeURIComponent(baseVal)}/${cleanPath}`;
  };

  function enforceDomPermissions(p) {
    window.imsPerms = p;
    const apply = () => {
      if (!document.body) return;
      if (!p.canAdd) document.querySelectorAll('[data-perm="add"], .btn-add').forEach(el => el.style.display = 'none');
      if (!p.canEdit) document.querySelectorAll('[data-perm="edit"], .btn-edit').forEach(el => el.style.display = 'none');
      if (!p.canDelete) document.querySelectorAll('[data-perm="delete"], .btn-delete').forEach(el => el.style.display = 'none');
      if (!p.canPrint) document.querySelectorAll('[data-perm="print"], .btn-print').forEach(el => el.style.display = 'none');
      if (!p.canView) {
        document.body.innerHTML = '<div style="padding:40px;text-align:center;font-family:sans-serif;color:#b91c1c;"><h3>Access Denied</h3><p>You do not have View permission for this form.</p></div>';
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
    else apply();
  }

  initChildSupabase(window.imsCloudConfig);
  enforceDomPermissions(perms);

  window.addEventListener('message', function (e) {
    if (!e.data || e.data.type !== 'IMS_CONTEXT_SYNC') return;
    if (e.data.cloudConfig) initChildSupabase(e.data.cloudConfig);
    if (e.data.user) window.imsUser = e.data.user;
    if (e.data.institute) window.imsInstitute = e.data.institute;
    if (e.data.permissions) {
      enforceDomPermissions({
        canAdd: !!e.data.permissions.canAdd,
        canEdit: !!e.data.permissions.canEdit,
        canView: !!e.data.permissions.canView,
        canDelete: !!e.data.permissions.canDelete,
        canPrint: !!e.data.permissions.canPrint
      });
    }
    window.dispatchEvent(new CustomEvent('imsReady', { detail: e.data }));
  });

  if (window.parent && window.parent !== window) {
    try { window.parent.postMessage({ type: 'REQUEST_IMS_CONTEXT' }, '*'); } catch (_) {}
  }
})();
