---
title: "Gallery"
permalink: /gallery/
---

<p class="gallery-intro">Here are some photos of us at work, having fun, and some of the flora and fauna we observe in Jericho Park. If you have images of Jericho you would like to share, <a href="mailto:jerichostewardship@gmail.com">please email us</a>.</p>
<p>If a thumbnail does not open, select <strong>Open image</strong> below it to view the full-size photo. In the photo viewer, swipe left or right to move between photos.</p>

{% assign gallery_years = site.data.gallery.albums | map: "year" | uniq | sort | reverse %}
{% comment %}Generate one selector per year because CSS cannot compare a selected value with data-year.{% endcomment %}
<style>
  {% for year in gallery_years %}
  .gallery:has(#gallery-year option[value="{{ year }}"]:checked) .album-card:not([data-year="{{ year }}"]) {
    display: none;
  }
  {% endfor %}
</style>

<div class="gallery">
  <div class="gallery-controls">
    <p>Browse photos by stewardship event.</p>
    <label class="gallery-year-filter" for="gallery-year">Filter by year
    <select id="gallery-year">
        <option value="all">All years ({{ site.data.gallery.albums.size }} album{% unless site.data.gallery.albums.size == 1 %}s{% endunless %})</option>
        {% for year in gallery_years %}
        {% assign year_albums = site.data.gallery.albums | where: "year", year %}
        <option value="{{ year }}">{{ year }} ({{ year_albums.size }} album{% unless year_albums.size == 1 %}s{% endunless %})</option>
        {% endfor %}
      </select>
    </label>
  </div>

  <div class="album-list">
    {% for album in site.data.gallery.albums %}
    <details class="album-card" id="album-{{ album.key }}" data-year="{{ album.year }}">
      <summary>
        <img class="album-cover" src="{{ album.photos.first.thumb | relative_url }}" width="{{ album.photos.first.width }}" height="{{ album.photos.first.height }}" alt="" loading="lazy">
        <span class="album-summary">
          <strong>{{ album.title | escape }}</strong>
          <span>{{ album.photos.size }} photos · {{ album.description | escape }}</span>
        </span>
      </summary>
      <div class="album-photos" role="group" aria-label="Photos from {{ album.title | escape }}">
        {% for photo in album.photos %}
        {% assign initial_photo = forloop.index %}
        {% comment %}The gallery validator enforces unique album date keys so each viewer ID stays unique.{% endcomment %}
        {% assign viewer_id = album.key | append: "-" | append: initial_photo %}
        <div class="gallery-photo" id="album-{{ album.key }}-photo-{{ forloop.index }}">
          <button class="photo-button" type="button" command="show-modal" commandfor="viewer-{{ viewer_id }}" aria-label="View photo {{ forloop.index }} of {{ forloop.length }}: {{ photo.caption | default: album.title | escape }}">
            <img src="{{ photo.thumb | relative_url }}" width="{{ photo.width }}" height="{{ photo.height }}" alt="" loading="lazy">
            {% if photo.caption != "" %}
            <span>{{ photo.caption | escape }}</span>
            {% endif %}
          </button>
          <a class="photo-original" href="{{ photo.full | relative_url }}" aria-label="Open image: photo {{ forloop.index }} of {{ forloop.length }}: {{ photo.caption | default: album.title | escape }}">Open image</a>
          <dialog class="photo-viewer" id="viewer-{{ viewer_id }}" aria-label="{{ album.title | escape }} photo viewer" closedby="any">
            <form method="dialog">
              <button class="viewer-close" type="submit" aria-label="Close photo viewer">&times;</button>
            </form>
            <div role="radiogroup" aria-label="Photos from {{ album.title | escape }}">
              {% comment %}Each thumbnail gets its own album slides so it opens on that photo without JavaScript; markup grows quadratically with album size.{% endcomment %}
              {% for slide in album.photos %}
                <div class="viewer-slide">
                  <input class="viewer-choice" type="radio" name="viewer-{{ viewer_id }}" id="slide-{{ viewer_id }}-{{ forloop.index }}" aria-label="Photo {{ forloop.index }} of {{ forloop.length }}: {{ slide.caption | default: slide.alt | escape }}"{% if forloop.index == initial_photo %} checked autofocus{% endif %}>
                  <div class="viewer-panel">
                    {% if forloop.first %}
                    <span class="viewer-prev is-disabled" aria-hidden="true">&larr;</span>
                    {% else %}
                    <label class="viewer-prev" for="slide-{{ viewer_id }}-{{ forloop.index | minus: 1 }}" aria-label="Previous photo">&larr;</label>
                    {% endif %}
                    <figure>
                      <img class="viewer-image" src="{{ slide.full | relative_url }}" width="{{ slide.width }}" height="{{ slide.height }}" alt="{{ slide.alt | escape }}" loading="lazy">
                      <figcaption class="viewer-caption">{{ slide.caption | default: slide.alt | escape }}</figcaption>
                    </figure>
                    {% if forloop.last %}
                    <span class="viewer-next is-disabled" aria-hidden="true">&rarr;</span>
                    {% else %}
                    <label class="viewer-next" for="slide-{{ viewer_id }}-{{ forloop.index | plus: 1 }}" aria-label="Next photo">&rarr;</label>
                    {% endif %}
                  </div>
                </div>
              {% endfor %}
            </div>
          </dialog>
        </div>
        {% endfor %}
      </div>
    </details>
    {% endfor %}
  </div>
</div>

<blockquote>
  <p>For over 40 years I have reveled in the beauty of the forest, the estuarine marsh, and other such places where I have spent much of my time. When stresses and strains get to me, even now, I need only take a forest walk, run my hands along the furrowed bark of a Douglas-fir, or watch the yellow and brown, big-leaf maple leaves sail effortlessly to the ground to be rejuvenated.</p>
  <cite>Neil Dawe, B.C. naturalist and author</cite>
</blockquote>
