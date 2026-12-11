/* JustHere — site vitrine : commerces en direct, carte, formulaires. */
(function () {
  'use strict';

  // Clé publique Supabase (« publishable ») : la même que dans les apps, faite pour être visible.
  var SUPABASE = 'https://cgoedsarzryxykakqgrl.supabase.co';
  var CLE = 'sb_publishable_6jme3pAcrtkPksnzqxtTtg_XILisIKH';
  var CONTACT = 'hippolyte.delrio@justhere.io';
  var CENTRE_PARIS = [2.3417, 48.8592];

  function api(chemin, options) {
    options = options || {};
    var entetes = Object.assign({ apikey: CLE, Authorization: 'Bearer ' + CLE }, options.headers || {});
    return fetch(SUPABASE + '/rest/v1/' + chemin, Object.assign({}, options, { headers: entetes }));
  }

  function pluriel(n, un, plusieurs) { return n + ' ' + (n > 1 ? plusieurs : un); }

  // ---------- Commerces en direct ----------
  // On n'affiche que les vrais commerces : avec une position, au moins un article,
  // et pas les comptes de test créés pendant le développement.
  var commercesPromesse = Promise.all([
    api('Stores?select=id,Name,Lat,Long,banner_url,image_url').then(function (r) { return r.ok ? r.json() : []; }),
    api('products?select=store_id').then(function (r) { return r.ok ? r.json() : []; })
  ]).then(function (res) {
    var articles = {};
    res[1].forEach(function (p) { if (p.store_id) articles[p.store_id] = (articles[p.store_id] || 0) + 1; });
    var liste = res[0].filter(function (c) {
      var nom = (c.Name || '').trim();
      return nom && typeof c.Lat === 'number' && typeof c.Long === 'number' &&
        articles[c.id] > 0 && !/\btest/i.test(nom) && !/^test/i.test(nom);
    }).map(function (c) {
      return { id: c.id, nom: c.Name.trim(), lat: c.Lat, lng: c.Long, image: c.banner_url || c.image_url || '', articles: articles[c.id] };
    });
    return liste;
  }).catch(function () { return []; });

  commercesPromesse.then(function (liste) {
    if (!liste.length) return;
    var n = liste.length;
    var pastille = document.getElementById('pastille-nb');
    if (pastille) { pastille.querySelector('b').textContent = n; pastille.hidden = false; if (n === 1) pastille.lastChild.textContent = ' commerce'; }
    var compteur = document.getElementById('compteur');
    if (compteur) {
      document.getElementById('nb-commerces').textContent = n;
      var total = liste.reduce(function (s, c) { return s + c.articles; }, 0);
      document.getElementById('nb-commerces-texte').textContent =
        (n > 1 ? 'commerces déjà sur JustHere' : 'commerce déjà sur JustHere') + ', ' + pluriel(total, 'article', 'articles') + ' en ligne';
      compteur.hidden = false;
    }
    // Le téléphone du haut montre de vrais commerces, avec leur bannière.
    var ecran = document.getElementById('ecran-commerces');
    var avecImage = liste.filter(function (c) { return c.image; });
    if (ecran && avecImage.length >= 2) {
      ecran.innerHTML = '';
      avecImage.slice(0, 2).forEach(function (c, i) {
        var carte = document.createElement('div');
        carte.className = 'ecran-carte';
        if (i === 0) carte.style.marginBottom = '12px';
        var ban = document.createElement('div');
        ban.className = 'ecran-banniere';
        ban.style.backgroundImage = 'url("' + encodeURI(c.image) + '")';
        var txt = document.createElement('div');
        var b = document.createElement('b'); b.textContent = c.nom;
        var s = document.createElement('small'); s.textContent = pluriel(c.articles, 'article', 'articles');
        txt.appendChild(b); txt.appendChild(s);
        carte.appendChild(ban); carte.appendChild(txt);
        ecran.appendChild(carte);
      });
    }
  });

  // ---------- Frais de livraison (FAQ) ----------
  api('fees?select=delivery_fee&order=created_at.desc&limit=1').then(function (r) { return r.ok ? r.json() : []; }).then(function (f) {
    var p = document.getElementById('faq-livraison');
    if (!p || !f.length || typeof f[0].delivery_fee !== 'number') return;
    var frais = f[0].delivery_fee;
    p.textContent = frais === 0
      ? "La livraison est actuellement offerte. Si des frais s'appliquent un jour, ils s'affichent toujours dans le panier, avant le paiement."
      : 'La livraison coûte ' + frais.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }) + ' par commande. Le montant s’affiche toujours dans le panier, avant le paiement.';
  }).catch(function () {});

  // ---------- Carte ----------
  function lancerCarte() {
    var conteneur = document.getElementById('carte');
    if (!conteneur || !window.maplibregl) return;
    if (maplibregl.supported && !maplibregl.supported()) {
      conteneur.innerHTML = '<p style="padding:24px;color:#6B5A4E">La carte ne peut pas s’afficher sur cet appareil. Retrouvez tous les commerces dans l’app JustHere.</p>';
      return;
    }
    var carte = new maplibregl.Map({
      container: conteneur,
      style: 'carte/style.json',
      center: CENTRE_PARIS,
      zoom: 11.2,
      minZoom: 9,
      maxZoom: 17,
      attributionControl: false,
      cooperativeGestures: true,
      locale: {
        'NavigationControl.ZoomIn': 'Zoomer',
        'NavigationControl.ZoomOut': 'Dézoomer',
        'NavigationControl.ResetBearing': 'Réorienter vers le nord',
        'CooperativeGesturesHandler.WindowsHelpText': 'Utilisez Ctrl + molette pour zoomer sur la carte',
        'CooperativeGesturesHandler.MacHelpText': 'Utilisez ⌘ + molette pour zoomer sur la carte',
        'CooperativeGesturesHandler.MobileHelpText': 'Utilisez deux doigts pour déplacer la carte'
      }
    });
    carte.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    carte.on('load', function () {
      fetch('carte/zone-paris.json').then(function (r) { return r.json(); }).then(function (zone) {
        var anneau = zone.geometry.coordinates[0];
        carte.addSource('masque', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[-1, 47], [6, 47], [6, 51], [-1, 51], [-1, 47]], anneau] } } });
        carte.addLayer({ id: 'masque', type: 'fill', source: 'masque', paint: { 'fill-color': '#1A140F', 'fill-opacity': 0.14 } });
        carte.addSource('zone', { type: 'geojson', data: zone });
        carte.addLayer({ id: 'zone', type: 'line', source: 'zone', paint: { 'line-color': '#ED7826', 'line-width': 3, 'line-dasharray': [2, 1.6] } });
        var bornes = anneau.reduce(function (b, p) { return b.extend(p); }, new maplibregl.LngLatBounds(anneau[0], anneau[0]));
        carte.fitBounds(bornes, { padding: 24, duration: 0 });
      }).catch(function () {});

      commercesPromesse.then(function (liste) {
        liste.forEach(function (c) {
          var bouton = document.createElement('button');
          bouton.type = 'button';
          bouton.className = 'marqueur';
          bouton.setAttribute('aria-label', c.nom);
          if (c.image) bouton.style.backgroundImage = 'url("' + encodeURI(c.image) + '")';
          var contenu = document.createElement('div');
          var nom = document.createElement('div'); nom.className = 'popup-nom'; nom.textContent = c.nom;
          var info = document.createElement('div'); info.className = 'popup-info'; info.textContent = pluriel(c.articles, 'article', 'articles') + ' dans l’app';
          var lien = document.createElement('a'); lien.className = 'popup-lien'; lien.href = 'app/'; lien.textContent = 'Commander dans l’app →';
          contenu.appendChild(nom); contenu.appendChild(info); contenu.appendChild(lien);
          var popup = new maplibregl.Popup({ offset: 30, closeButton: false, maxWidth: '260px' }).setDOMContent(contenu);
          new maplibregl.Marker({ element: bouton, anchor: 'center' }).setLngLat([c.lng, c.lat]).setPopup(popup).addTo(carte);
        });
      });
    });
  }

  var blocCarte = document.getElementById('carte-commerces');
  if (blocCarte && 'IntersectionObserver' in window) {
    var observateur = new IntersectionObserver(function (entrees) {
      if (entrees.some(function (e) { return e.isIntersecting; })) {
        observateur.disconnect();
        if (window.maplibregl) lancerCarte(); else window.addEventListener('load', lancerCarte);
      }
    }, { rootMargin: '400px' });
    observateur.observe(blocCarte);
  } else {
    window.addEventListener('load', lancerCarte);
  }

  // ---------- Formulaires (commerçants, livreurs, autres villes) ----------
  Array.prototype.forEach.call(document.querySelectorAll('form[data-type]'), function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var message = form.querySelector('.message-form');
      var bouton = form.querySelector('button[type="submit"]');
      var donnees = { type: form.getAttribute('data-type') };
      var manquant = null;
      Array.prototype.forEach.call(form.querySelectorAll('input[name]:not(.pot-de-miel), textarea[name]'), function (champ) {
        var v = champ.value.trim();
        if (champ.required && !v && !manquant) manquant = champ;
        if (v) donnees[champ.name] = v.slice(0, 160);
      });
      message.className = 'message-form';
      if (manquant) {
        message.classList.add('erreur');
        message.textContent = 'Merci de remplir ce champ.';
        manquant.focus();
        return;
      }
      if (form.querySelector('.pot-de-miel').value) { message.classList.add('ok'); message.textContent = 'Merci !'; return; }
      bouton.disabled = true;
      api('site_contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(donnees)
      }).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        form.reset();
        message.classList.add('ok');
        message.textContent = donnees.type === 'ville'
          ? 'Merci ! On vous prévient dès que JustHere arrive près de chez vous.'
          : 'Merci ! On vous recontacte très vite.';
      }).catch(function () {
        message.classList.add('erreur');
        message.innerHTML = 'L’envoi n’a pas marché. Écrivez-nous à <a href="mailto:' + CONTACT + '">' + CONTACT + '</a>.';
      }).then(function () { bouton.disabled = false; });
    });
  });
})();
