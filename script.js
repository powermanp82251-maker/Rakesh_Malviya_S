/* Shared UI interactions: mobile nav, CV modal, hover reels, category filters, lightbox, ArtStation 3D project viewer, email copy */

document.addEventListener("DOMContentLoaded", () => {
  const openModalEl = (el) => {
    if (!el) return;
    el.classList.add("open");
    el.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  };

  const closeModalEl = (el, keepBodyLocked = false) => {
    if (!el) return;
    el.classList.remove("open");
    el.setAttribute("aria-hidden", "true");
    if (!keepBodyLocked) {
      document.body.style.overflow = "";
    }
  };

  const appendMediaZoom = (card, onOpen) => {
    const zoomBtn = document.createElement("button");
    zoomBtn.type = "button";
    zoomBtn.className = "as-media-zoom";
    zoomBtn.textContent = "Fullscreen ⤢";
    zoomBtn.addEventListener("click", onOpen);
    card.appendChild(zoomBtn);
  };

  // 1. Mobile navigation drawer
  const menuToggle = document.getElementById("menuToggle");
  const navLinks = document.getElementById("navLinks");
  if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
    });
    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Smooth scroll to top for #top links without page reload jerk
  document.querySelectorAll('a[href="#top"]').forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (window.location.hash) {
        history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    });
  });

  // Shared toolbar-free PDF.js full-width page renderer (used by CV modal, Resume page, and Art Book)
  const loadPdfJs = () => new Promise((resolve, reject) => {
    if (window.pdfjsLib) {
      resolve(window.pdfjsLib);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    script.onload = () => {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        resolve(window.pdfjsLib);
      } else {
        reject(new Error("pdfjsLib missing"));
      }
    };
    script.onerror = () => reject(new Error("Failed to load PDF.js"));
    document.head.appendChild(script);
  });

  const renderPdfPages = async (containerEl, scrollRoot, metaEl) => {
    if (!containerEl || containerEl.dataset.pdfLoaded === "1") return;
    containerEl.dataset.pdfLoaded = "1";
    const pdfUrl = containerEl.getAttribute("data-pdf");
    if (!pdfUrl) return;

    try {
      const pdfjsLib = await loadPdfJs();
      const pdf = await pdfjsLib.getDocument(pdfUrl).promise;
      const totalPages = pdf.numPages;
      if (metaEl) {
        metaEl.textContent = `${totalPages} Pages · Full Preview`;
      }
      containerEl.innerHTML = "";

      const renderPage = async (pageNum, holder, canvas) => {
        if (holder.dataset.rendered === "1") return;
        holder.dataset.rendered = "1";
        const page = await pdf.getPage(pageNum);
        const targetWidth = Math.max(containerEl.clientWidth || 820, 640);
        const baseViewport = page.getViewport({ scale: 1 });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const scale = (targetWidth / baseViewport.width) * dpr;
        const viewport = page.getViewport({ scale });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext("2d");
        await page.render({ canvasContext: ctx, viewport }).promise;
      };

      const pageObserver = "IntersectionObserver" in window
        ? new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const holder = entry.target;
              const pageNum = Number(holder.dataset.page);
              const canvas = holder.querySelector("canvas");
              if (pageNum && canvas) {
                renderPage(pageNum, holder, canvas);
              }
              pageObserver.unobserve(holder);
            }
          });
        }, { root: scrollRoot || null, rootMargin: "600px 0px" })
        : null;

      const frag = document.createDocumentFragment();
      const eagerTargets = [];

      for (let p = 1; p <= totalPages; p += 1) {
        const holder = document.createElement("div");
        holder.className = "grad-artbook-page";
        holder.dataset.page = String(p);

        const canvas = document.createElement("canvas");
        holder.appendChild(canvas);

        if (totalPages > 1) {
          const num = document.createElement("span");
          num.className = "grad-artbook-num";
          num.textContent = `${p} / ${totalPages}`;
          holder.appendChild(num);
        }

        frag.appendChild(holder);

        if (p <= 3 || !pageObserver) {
          eagerTargets.push([p, holder, canvas]);
        } else {
          pageObserver.observe(holder);
        }
      }

      containerEl.appendChild(frag);
      eagerTargets.forEach(([p, holder, canvas]) => renderPage(p, holder, canvas));
    } catch (err) {
      if (metaEl) metaEl.textContent = "PDF Preview";
      containerEl.innerHTML = `<iframe class="modal-frame" style="min-height: 70vh;" src="${pdfUrl}#toolbar=0&navpanes=0&view=FitH" title="PDF Preview"></iframe>`;
    }
  };

  // 2. CV preview modal & Resume page
  const cvModal = document.getElementById("cvModal");
  const cvPdfPages = document.getElementById("cvPdfPages");
  const resumePdfPages = document.getElementById("resumePdfPages");
  const openCvButtons = document.querySelectorAll("[data-open-cv]");
  const closeCvButtons = document.querySelectorAll("[data-close-cv]");

  if (resumePdfPages) {
    renderPdfPages(resumePdfPages, null, null);
  }

  const openCvModal = () => {
    openModalEl(cvModal);
    if (cvPdfPages) {
      renderPdfPages(cvPdfPages, cvPdfPages, null);
    }
  };

  const closeCvModal = () => closeModalEl(cvModal);

  openCvButtons.forEach((btn) => btn.addEventListener("click", openCvModal));
  closeCvButtons.forEach((btn) => btn.addEventListener("click", closeCvModal));

  if (cvModal) {
    cvModal.addEventListener("click", (e) => {
      if (e.target === cvModal) closeCvModal();
    });
  }

  const isLocalHost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

  // 3. Hover-to-play videos across cards, animation reels, and cycle studies
  document.querySelectorAll("[data-hover-video], .reel-card, .cycle-card").forEach((card) => {
    const video = card.querySelector("video");
    if (!video) return;
    if (!isLocalHost && card.classList.contains("anim-hero-card")) return;
    card.addEventListener("mouseenter", () => {
      video.muted = true;
      video.play().catch(() => {});
    });
    card.addEventListener("mouseleave", () => {
      if (video.muted) {
        video.pause();
      }
    });
  });

  // 3b. Graduation Project Showcase Window (local MP4 on localhost, YouTube embed fallback on public hosts + auto-pause on scroll)
  const gradModal = document.getElementById("gradModal");
  const gradScrollBody = document.getElementById("gradScrollBody");
  const gradVideoBox = document.getElementById("gradVideoBox");
  const gradVideo = document.getElementById("gradVideo");
  const gradArtBookPages = document.getElementById("gradArtBookPages");
  const gradArtBookMeta = document.getElementById("gradArtBookMeta");
  const gradStatus = document.getElementById("gradVideoStatus");
  const gradPlayToggle = document.getElementById("gradPlayToggle");
  const gradMuteToggle = document.getElementById("gradMuteToggle");

  let gradYtFrame = null;
  let ytPaused = false;
  let ytMuted = false;

  const sendYtCommand = (func) => {
    if (!gradYtFrame || !gradYtFrame.contentWindow) return;
    gradYtFrame.contentWindow.postMessage(JSON.stringify({ event: "command", func, args: [] }), "*");
  };

  const ensureGradYouTube = (autoplay = true) => {
    if (!gradVideoBox) return null;
    const baseUrl = gradVideoBox.getAttribute("data-yt-embed");
    if (!baseUrl) return null;
    if (!gradYtFrame) {
      gradVideoBox.innerHTML = "";
      gradYtFrame = document.createElement("iframe");
      gradYtFrame.src = `${baseUrl}?autoplay=${autoplay ? 1 : 0}&enablejsapi=1&rel=0&playsinline=1`;
      gradYtFrame.title = "BedTime — Graduation Project Film";
      gradYtFrame.referrerPolicy = "strict-origin-when-cross-origin";
      gradYtFrame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      gradYtFrame.allowFullscreen = true;
      gradVideoBox.appendChild(gradYtFrame);
    }
    return gradYtFrame;
  };

  if (gradVideo && gradVideoBox) {
    if (!isLocalHost) {
      // Public deployment (e.g. GitHub Pages): use YouTube embed without requesting excluded large MP4
      gradVideo.pause();
    } else {
      const localSource = gradVideo.querySelector("source");
      if (localSource) {
        localSource.addEventListener("error", () => ensureGradYouTube(gradModal && gradModal.classList.contains("open")));
      }
    }
  }

  const syncGradControls = () => {
    const paused = gradYtFrame ? ytPaused : (gradVideo ? gradVideo.paused : true);
    const muted = gradYtFrame ? ytMuted : (gradVideo ? gradVideo.muted : false);
    if (gradPlayToggle) gradPlayToggle.textContent = paused ? "Play" : "Pause";
    if (gradMuteToggle) gradMuteToggle.textContent = muted ? "Unmute" : "Mute";
  };

  const openGradModal = () => {
    if (!gradModal) return;
    if (gradScrollBody) gradScrollBody.scrollTop = 0;
    openModalEl(gradModal);
    renderPdfPages(gradArtBookPages, gradScrollBody, gradArtBookMeta);

    // Pause any hero hover video before starting main showcase playback
    document.querySelectorAll(".anim-hero-card video").forEach((v) => v.pause());

    if (!isLocalHost && gradVideoBox && gradVideoBox.getAttribute("data-yt-embed")) {
      const frame = ensureGradYouTube(true);
      if (frame) {
        ytPaused = false;
        ytMuted = false;
        sendYtCommand("playVideo");
        if (gradStatus) gradStatus.textContent = "Playing via YouTube · Pauses automatically when you scroll down";
        syncGradControls();
        return;
      }
    }

    if (gradVideo && !gradYtFrame) {
      gradVideo.currentTime = 0;
      gradVideo.muted = false;
      gradVideo.play().then(() => {
        if (gradStatus) gradStatus.textContent = "Playing · Pauses automatically when you scroll down";
        syncGradControls();
      }).catch(() => {
        gradVideo.muted = true;
        gradVideo.play().catch(() => {});
        if (gradStatus) gradStatus.textContent = "Playing (muted) · Pauses automatically when you scroll down";
        syncGradControls();
      });
    }
  };

  const closeGradModal = () => {
    if (!gradModal) return;
    if (gradYtFrame) {
      sendYtCommand("pauseVideo");
      ytPaused = true;
    } else if (gradVideo) {
      gradVideo.pause();
    }
    closeModalEl(gradModal);
  };

  const toggleGradPlayback = () => {
    if (gradYtFrame) {
      ytPaused = !ytPaused;
      sendYtCommand(ytPaused ? "pauseVideo" : "playVideo");
      if (gradStatus) gradStatus.textContent = ytPaused ? "Paused" : "Playing via YouTube · Pauses automatically when you scroll down";
      syncGradControls();
      return;
    }
    if (!gradVideo) return;
    if (gradVideo.paused) {
      gradVideo.play().catch(() => {});
      if (gradStatus) gradStatus.textContent = "Playing · Pauses automatically when you scroll down";
    } else {
      gradVideo.pause();
      if (gradStatus) gradStatus.textContent = "Paused";
    }
    syncGradControls();
  };

  const pauseGradOnScroll = () => {
    if (gradYtFrame) {
      if (ytPaused) return;
      ytPaused = true;
      sendYtCommand("pauseVideo");
      if (gradStatus) gradStatus.textContent = "Paused automatically on scroll — click Play to resume";
      syncGradControls();
      return;
    }
    if (!gradVideo || gradVideo.paused) return;
    gradVideo.pause();
    if (gradStatus) gradStatus.textContent = "Paused automatically on scroll — click Play to resume";
    syncGradControls();
  };

  if (gradModal) {
    document.querySelectorAll("[data-open-graduation]").forEach((trigger) => {
      trigger.addEventListener("click", (e) => {
        if (e.target.closest("a")) return;
        e.stopPropagation();
        openGradModal();
      });
    });

    document.querySelectorAll("[data-close-grad]").forEach((btn) => {
      btn.addEventListener("click", closeGradModal);
    });

    if (gradVideo) {
      gradVideo.addEventListener("click", toggleGradPlayback);
      gradVideo.addEventListener("play", syncGradControls);
      gradVideo.addEventListener("pause", syncGradControls);
    }

    if (gradPlayToggle) {
      gradPlayToggle.addEventListener("click", toggleGradPlayback);
    }

    if (gradMuteToggle) {
      gradMuteToggle.addEventListener("click", () => {
        if (gradYtFrame) {
          ytMuted = !ytMuted;
          sendYtCommand(ytMuted ? "mute" : "unMute");
        } else if (gradVideo) {
          gradVideo.muted = !gradVideo.muted;
        }
        syncGradControls();
      });
    }

    // Auto-pause the video when scrolling down toward the Art Book & BedTime image
    if (gradScrollBody && gradVideoBox) {
      gradScrollBody.addEventListener("scroll", () => {
        if (!gradModal.classList.contains("open")) return;
        if (gradYtFrame ? ytPaused : (!gradVideo || gradVideo.paused)) return;
        if (gradScrollBody.scrollTop > 180) {
          pauseGradOnScroll();
          return;
        }
        const box = gradVideoBox.getBoundingClientRect();
        const containerBox = gradScrollBody.getBoundingClientRect();
        const visibleHeight = Math.min(box.bottom, containerBox.bottom) - Math.max(box.top, containerBox.top);
        if (box.height > 0 && visibleHeight / box.height < 0.45) {
          pauseGradOnScroll();
        }
      }, { passive: true });

      if ("IntersectionObserver" in window) {
        const obs = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (gradModal.classList.contains("open") && entry.intersectionRatio < 0.45) {
              pauseGradOnScroll();
            }
          });
        }, { root: gradScrollBody, threshold: [0, 0.45, 0.75] });
        obs.observe(gradVideoBox);
      }
    }
  }

  // 4. Media lightbox (reusable across pages & inside ArtStation viewer)
  const lightbox = document.getElementById("lightboxModal");
  const lightboxBody = document.getElementById("lightboxBody");
  const lightboxTitle = document.getElementById("lightboxTitle");
  const closeLightboxBtns = document.querySelectorAll("[data-close-lightbox]");

  const openLightbox = (src, type, title) => {
    if (!lightbox || !lightboxBody || !src) return;
    if (lightboxTitle) lightboxTitle.textContent = title || "Preview";
    lightboxBody.innerHTML = "";

    if (type === "video") {
      const vid = document.createElement("video");
      if (Array.isArray(src)) {
        src.forEach((s) => {
          const source = document.createElement("source");
          source.src = s.src;
          if (s.type) source.type = s.type;
          vid.appendChild(source);
        });
      } else {
        vid.src = src;
      }
      vid.autoplay = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.muted = false;
      vid.style.cursor = "pointer";
      vid.title = "Click to pause / play";
      vid.addEventListener("click", () => {
        if (vid.paused) vid.play().catch(() => {});
        else vid.pause();
      });
      lightboxBody.appendChild(vid);
      vid.play().catch(() => {
        vid.muted = true;
        vid.play().catch(() => {});
      });
    } else if (type === "youtube") {
      const iframe = document.createElement("iframe");
      iframe.src = src;
      iframe.title = title || "Video Player";
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      iframe.allowFullscreen = true;
      iframe.style.width = "min(960px, 88vw)";
      iframe.style.aspectRatio = "16 / 9";
      iframe.style.border = "none";
      lightboxBody.appendChild(iframe);
    } else {
      const img = document.createElement("img");
      img.src = src;
      img.alt = title || "Preview";
      lightboxBody.appendChild(img);
    }

    openModalEl(lightbox);
  };

  const closeLightbox = () => {
    if (!lightbox || !lightboxBody) return;
    lightboxBody.innerHTML = "";
    const keepLocked = (asViewer && asViewer.classList.contains("open")) || (viewer2d && viewer2d.classList.contains("open"));
    closeModalEl(lightbox, Boolean(keepLocked));
  };

  document.querySelectorAll("[data-lightbox-src]").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      openLightbox(
        trigger.getAttribute("data-lightbox-src"),
        trigger.getAttribute("data-lightbox-type") || "image",
        trigger.getAttribute("data-lightbox-title") || "Preview"
      );
    });
  });

  closeLightboxBtns.forEach((btn) => btn.addEventListener("click", closeLightbox));
  if (lightbox) {
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) closeLightbox();
    });
  }

  // 4b. Click-to-enlarge for all reel & cycle videos on 3d-anim.html
  document.querySelectorAll(".reel-card, .cycle-card").forEach((card) => {
    const vid = card.querySelector("video");
    if (!vid) return;
    const titleEl = card.querySelector("h2, .cycle-card-label");
    const title = titleEl ? titleEl.textContent.trim() : "3D Animation";
    const sources = Array.from(vid.querySelectorAll("source")).map((s) => ({
      src: s.getAttribute("src"),
      type: s.getAttribute("type") || ""
    })).filter((s) => s.src);

    vid.addEventListener("click", () => {
      vid.pause();
      openLightbox(sources.length ? sources : vid.currentSrc, "video", title);
    });
  });

  // 5. ArtStation-style 3D Works Grid & Full Project Viewer
  const galleryGrid = document.getElementById("galleryGrid");
  const asViewer = document.getElementById("asViewerModal");
  const projects = Array.isArray(window.ARTSTATION_PROJECTS) ? window.ARTSTATION_PROJECTS : [];
  let currentProjectIndex = -1;

  const formatDate = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  };

  const closeAsViewer = (updateHash = true) => {
    if (!asViewer) return;
    closeModalEl(asViewer);
    const stack = document.getElementById("asMediaStack");
    if (stack) stack.innerHTML = "";
    currentProjectIndex = -1;
    if (updateHash && window.location.hash.startsWith("#project=")) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  };

  const openAsViewer = (hashId, pushHash = true) => {
    if (!asViewer || !projects.length) return;
    const idx = projects.findIndex((p) => p.hash_id === hashId);
    if (idx === -1) return;
    currentProjectIndex = idx;
    const proj = projects[idx];

    const topTitle = document.getElementById("asTopTitle");
    const topMeta = document.getElementById("asTopMeta");
    const extLink = document.getElementById("asOpenOriginal");
    const sideTitle = document.getElementById("asProjectTitle");
    const sideDesc = document.getElementById("asProjectDesc");
    const showMoreBtn = document.getElementById("asShowMoreBtn");
    const sideMeta = document.getElementById("asProjectMeta");
    const softList = document.getElementById("asSoftwareList");
    const tagList = document.getElementById("asTagList");
    const moreGrid = document.getElementById("asMoreGrid");
    const mediaStack = document.getElementById("asMediaStack");
    const mediaCol = document.getElementById("asMediaColumn");

    if (topTitle) topTitle.textContent = proj.title;
    const imgCount = proj.assets.filter((a) => a.asset_type !== "video_clip").length;
    const vidCount = proj.assets.filter((a) => a.asset_type === "video_clip").length;
    const countsText = [
      imgCount ? `${imgCount} ${imgCount === 1 ? "Render" : "Renders"}` : "",
      vidCount ? `${vidCount} ${vidCount === 1 ? "Video" : "Videos"}` : ""
    ].filter(Boolean).join(" · ");

    if (topMeta) topMeta.textContent = `${idx + 1} / ${projects.length} · ${countsText}`;
    if (extLink) extLink.href = proj.permalink;
    if (sideTitle) sideTitle.textContent = proj.title;

    if (sideDesc && showMoreBtn) {
      sideDesc.textContent = proj.description || "3D artwork created by Rakesh Malviya S.";
      const longDesc = (proj.description || "").length > 210;
      sideDesc.classList.toggle("is-clamped", longDesc);
      showMoreBtn.style.display = longDesc ? "inline-block" : "none";
      showMoreBtn.textContent = "Show more";
      showMoreBtn.onclick = () => {
        const clamped = sideDesc.classList.toggle("is-clamped");
        showMoreBtn.textContent = clamped ? "Show more" : "Show less";
      };
    }

    if (sideMeta) {
      sideMeta.innerHTML = `<span>${formatDate(proj.published_at)}</span><span>${countsText}</span>`;
    }

    if (softList) {
      softList.innerHTML = "";
      (proj.software || []).forEach((sw) => {
        const pill = document.createElement("span");
        pill.className = "as-software-pill";
        if (sw.icon_url) {
          const icon = document.createElement("img");
          icon.src = sw.icon_url;
          icon.alt = sw.name;
          pill.appendChild(icon);
        }
        const label = document.createElement("span");
        label.textContent = sw.name;
        pill.appendChild(label);
        softList.appendChild(pill);
      });
    }

    if (tagList) {
      tagList.innerHTML = "";
      (proj.tags || []).forEach((tag) => {
        const cleanTag = String(tag).replace(/^#/, "");
        const chip = document.createElement("span");
        chip.className = "as-tag-pill";
        chip.textContent = `#${cleanTag}`;
        tagList.appendChild(chip);
      });
    }

    if (mediaStack) {
      mediaStack.innerHTML = "";
      const stackFrag = document.createDocumentFragment();
      proj.assets.forEach((asset, aIdx) => {
        const card = document.createElement("div");
        card.className = "as-media-item";
        const mediaTitle = `${proj.title} (${aIdx + 1}/${proj.assets.length})`;

        if (asset.asset_type === "video_clip" && asset.video_url) {
          const openVid = () => openLightbox(asset.video_url, "video", mediaTitle);
          const vid = document.createElement("video");
          vid.src = asset.video_url;
          if (asset.image_url) vid.poster = asset.image_url;
          vid.autoplay = true;
          vid.muted = true;
          vid.loop = true;
          vid.playsInline = true;
          vid.preload = "metadata";
          vid.style.cursor = "zoom-in";
          vid.addEventListener("click", openVid);
          card.appendChild(vid);
          appendMediaZoom(card, openVid);
        } else {
          const openImg = () => openLightbox(asset.image_url, "image", mediaTitle);
          const img = document.createElement("img");
          img.src = asset.image_url;
          img.alt = `${proj.title} — Render ${aIdx + 1}`;
          img.loading = aIdx < 3 ? "eager" : "lazy";
          img.decoding = "async";
          img.style.cursor = "zoom-in";
          img.addEventListener("click", openImg);
          card.appendChild(img);
          appendMediaZoom(card, openImg);
        }

        if (asset.caption) {
          const cap = document.createElement("div");
          cap.className = "as-media-caption";
          cap.textContent = asset.caption;
          card.appendChild(cap);
        }

        stackFrag.appendChild(card);
      });
      mediaStack.appendChild(stackFrag);
    }

    if (moreGrid) {
      moreGrid.innerHTML = "";
      const moreFrag = document.createDocumentFragment();
      projects.filter((p) => p.hash_id !== proj.hash_id).slice(0, 9).forEach((other) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "as-more-thumb";
        btn.title = other.title;
        const img = document.createElement("img");
        img.src = other.cover_thumb;
        img.alt = other.title;
        img.loading = "lazy";
        img.decoding = "async";
        btn.appendChild(img);
        btn.addEventListener("click", () => openAsViewer(other.hash_id));
        moreFrag.appendChild(btn);
      });
      moreGrid.appendChild(moreFrag);
    }

    if (mediaCol) mediaCol.scrollTop = 0;
    openModalEl(asViewer);

    if (pushHash) {
      history.replaceState(null, "", `#project=${proj.hash_id}`);
    }
  };

  const stepAsProject = (delta) => {
    if (currentProjectIndex === -1 || !projects.length) return;
    const nextIdx = (currentProjectIndex + delta + projects.length) % projects.length;
    openAsViewer(projects[nextIdx].hash_id);
  };

  if (galleryGrid && projects.length) {
    galleryGrid.innerHTML = "";
    const gridFrag = document.createDocumentFragment();
    projects.forEach((proj, idx) => {
      const card = document.createElement("article");
      card.className = "gallery-card";
      card.setAttribute("data-category", (proj.categories || []).join(","));

      const thumbWrap = document.createElement("div");
      thumbWrap.className = "gallery-thumb";
      thumbWrap.addEventListener("click", () => openAsViewer(proj.hash_id));

      const img = document.createElement("img");
      img.src = proj.cover_thumb;
      img.alt = `${proj.title} 3D render`;
      img.loading = idx < 3 ? "eager" : "lazy";
      img.decoding = "async";
      thumbWrap.appendChild(img);

      const badge = document.createElement("span");
      badge.className = "showcase-badge";
      badge.textContent = `${proj.assets.length} Media`;
      thumbWrap.appendChild(badge);

      const body = document.createElement("div");
      body.className = "gallery-body";

      const tag = document.createElement("span");
      tag.className = "gallery-tag";
      tag.textContent = proj.label || "3D Artwork";

      const h3 = document.createElement("h3");
      h3.textContent = proj.title;
      h3.style.cursor = "pointer";
      h3.addEventListener("click", () => openAsViewer(proj.hash_id));

      const desc = document.createElement("p");
      const rawDesc = (proj.description || "").replace(/\s+/g, " ").trim();
      desc.textContent = rawDesc.length > 115 ? `${rawDesc.slice(0, 112)}...` : rawDesc;

      const row = document.createElement("div");
      row.className = "card-link-row";

      const viewBtn = document.createElement("button");
      viewBtn.type = "button";
      viewBtn.className = "card-ext-link";
      viewBtn.textContent = "Inspect Project →";
      viewBtn.addEventListener("click", () => openAsViewer(proj.hash_id));

      const ext = document.createElement("a");
      ext.href = proj.permalink;
      ext.target = "_blank";
      ext.rel = "noopener noreferrer";
      ext.className = "card-ext-link";
      ext.style.color = "var(--text-muted)";
      ext.textContent = "ArtStation ↗";

      row.appendChild(viewBtn);
      row.appendChild(ext);

      body.appendChild(tag);
      body.appendChild(h3);
      body.appendChild(desc);
      body.appendChild(row);

      card.appendChild(thumbWrap);
      card.appendChild(body);
      gridFrag.appendChild(card);
    });
    galleryGrid.appendChild(gridFrag);
    if (window.registerPortfolioMotion) window.registerPortfolioMotion(galleryGrid);

    const copyProjBtn = document.getElementById("asCopyLinkBtn");
    if (copyProjBtn) {
      copyProjBtn.addEventListener("click", () => {
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(window.location.href).then(() => {
          const orig = copyProjBtn.textContent;
          copyProjBtn.textContent = "Link Copied";
          setTimeout(() => { copyProjBtn.textContent = orig; }, 1400);
        }).catch(() => {});
      });
    }

    document.querySelectorAll("[data-close-as]").forEach((btn) => {
      btn.addEventListener("click", () => closeAsViewer(true));
    });

    const prevBtn = document.getElementById("asPrevBtn");
    const nextBtn = document.getElementById("asNextBtn");
    if (prevBtn) prevBtn.addEventListener("click", () => stepAsProject(-1));
    if (nextBtn) nextBtn.addEventListener("click", () => stepAsProject(1));

    // Open direct deep-link if hash is present
    const checkHash = () => {
      const m = window.location.hash.match(/^#project=([A-Za-z0-9]+)$/);
      if (m) {
        openAsViewer(m[1], false);
      }
    };
    checkHash();
    window.addEventListener("hashchange", checkHash);
  }

  // 5b. 2D Works Multi-Image Gallery, Viewer & Owner-Only Upload Studio
  const gallery2dGrid = document.getElementById("gallery2dGrid");
  const viewer2d = document.getElementById("viewer2dModal");
  const studio2d = document.getElementById("studio2dModal");
  let projects2d = Array.isArray(window.PROJECTS_2D) ? window.PROJECTS_2D.slice() : [];
  let current2dIndex = -1;
  let activeCategoryFilter = "all";
  const isOwnerMode =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    new URLSearchParams(window.location.search).get("studio") === "1";
  let persist2dProjects = null;

  const applyFilter = (category) => {
    activeCategoryFilter = category || "all";
    const items = document.querySelectorAll("[data-category]");
    const countEl = document.getElementById("filterCount");
    const emptyEl = document.getElementById("emptyState");
    let visibleCount = 0;

    items.forEach((item) => {
      const itemCats = (item.getAttribute("data-category") || "")
        .split(",")
        .map((s) => s.trim().toLowerCase());
      const show = activeCategoryFilter === "all" || itemCats.includes(activeCategoryFilter.toLowerCase());
      item.classList.toggle("is-hidden", !show);
      if (show) visibleCount += 1;
    });

    if (countEl) {
      countEl.textContent = `Showing ${visibleCount} ${visibleCount === 1 ? "project" : "projects"}`;
    }
    if (emptyEl) {
      emptyEl.classList.toggle("visible", visibleCount === 0);
    }
  };

  const close2dViewer = () => {
    if (!viewer2d) return;
    closeModalEl(viewer2d);
    const stack = document.getElementById("v2dMediaStack");
    if (stack) stack.innerHTML = "";
    current2dIndex = -1;
  };

  const appendToolPills = (container, toolsText) => {
    if (!container || !toolsText) return;
    String(toolsText).split(",").forEach((raw) => {
      const t = raw.trim();
      if (!t) return;
      const pill = document.createElement("span");
      pill.className = "as-tag-pill";
      pill.textContent = t;
      container.appendChild(pill);
    });
  };

  const open2dViewer = (projectId) => {
    if (!viewer2d || !projects2d.length) return;
    const idx = projects2d.findIndex((p) => p.id === projectId);
    if (idx === -1) return;
    current2dIndex = idx;
    const proj = projects2d[idx];
    const imgs = Array.isArray(proj.images) ? proj.images : [];

    const topTitle = document.getElementById("v2dTopTitle");
    const topMeta = document.getElementById("v2dTopMeta");
    const extLink = document.getElementById("v2dExtLink");
    const catTag = document.getElementById("v2dCategoryTag");
    const titleEl = document.getElementById("v2dProjectTitle");
    const descEl = document.getElementById("v2dProjectDesc");
    const metaEl = document.getElementById("v2dProjectMeta");
    const toolsEl = document.getElementById("v2dToolsList");
    const moreGrid = document.getElementById("v2dMoreGrid");
    const mediaStack = document.getElementById("v2dMediaStack");
    const mediaCol = document.getElementById("v2dMediaColumn");

    if (topTitle) topTitle.textContent = proj.title;
    if (topMeta) topMeta.textContent = `${idx + 1} / ${projects2d.length} · ${imgs.length} ${imgs.length === 1 ? "Image" : "Images"}`;
    if (extLink) {
      extLink.href = proj.link || "https://www.instagram.com/tsukino_kitai/";
      extLink.textContent = proj.link ? "Open Post ↗" : "Instagram ↗";
    }
    if (catTag) catTag.textContent = proj.category || "2D Art";
    if (titleEl) titleEl.textContent = proj.title;
    if (descEl) descEl.textContent = proj.description || "2D artwork by Rakesh Malviya S.";
    if (metaEl) metaEl.innerHTML = `<span>${proj.date || ""}</span><span>${imgs.length} ${imgs.length === 1 ? "Image" : "Images"}</span>`;

    if (toolsEl) {
      toolsEl.innerHTML = "";
      appendToolPills(toolsEl, proj.tools || "Photoshop, Krita");
    }

    if (mediaStack) {
      mediaStack.innerHTML = "";
      const stackFrag = document.createDocumentFragment();
      imgs.forEach((im, i) => {
        const item = document.createElement("div");
        item.className = "as-media-item";
        const openImg = () => openLightbox(im.src, "image", im.caption || `${proj.title} (${i + 1}/${imgs.length})`);

        const img = document.createElement("img");
        img.src = im.src;
        img.alt = im.caption || `${proj.title} — Image ${i + 1}`;
        img.loading = i < 3 ? "eager" : "lazy";
        img.decoding = "async";
        img.style.cursor = "zoom-in";
        img.addEventListener("click", openImg);
        item.appendChild(img);
        appendMediaZoom(item, openImg);

        if (im.caption) {
          const cap = document.createElement("div");
          cap.className = "as-media-caption";
          cap.textContent = im.caption;
          item.appendChild(cap);
        }

        stackFrag.appendChild(item);
      });
      mediaStack.appendChild(stackFrag);
    }

    if (moreGrid) {
      moreGrid.innerHTML = "";
      const moreFrag = document.createDocumentFragment();
      projects2d.filter((p) => p.id !== proj.id).slice(0, 9).forEach((other) => {
        const cover = other.images && other.images[0] ? other.images[0].src : "";
        if (!cover) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "as-more-thumb";
        btn.title = other.title;
        const thumb = document.createElement("img");
        thumb.src = cover;
        thumb.alt = other.title;
        thumb.loading = "lazy";
        thumb.decoding = "async";
        btn.appendChild(thumb);
        btn.addEventListener("click", () => open2dViewer(other.id));
        moreFrag.appendChild(btn);
      });
      moreGrid.appendChild(moreFrag);
    }

    if (mediaCol) mediaCol.scrollTop = 0;
    openModalEl(viewer2d);
  };

  const step2dProject = (delta) => {
    if (current2dIndex === -1 || !projects2d.length) return;
    const nextIdx = (current2dIndex + delta + projects2d.length) % projects2d.length;
    open2dViewer(projects2d[nextIdx].id);
  };

  const RATIO_CACHE_KEY = "2d_img_ratios_v1";
  let imageRatioCache = {};
  try {
    imageRatioCache = JSON.parse(localStorage.getItem(RATIO_CACHE_KEY) || "{}") || {};
  } catch (err) {
    imageRatioCache = {};
  }

  const saveRatioCache = () => {
    try {
      localStorage.setItem(RATIO_CACHE_KEY, JSON.stringify(imageRatioCache));
    } catch (err) {
      // Ignore storage quota restrictions
    }
  };

  const measureMissingImageRatios = async (list) => {
    const missingSet = new Set();
    list.forEach((p) => {
      (Array.isArray(p.images) ? p.images : []).forEach((im) => {
        if (im && im.src && !imageRatioCache[im.src]) {
          missingSet.add(im.src);
        }
      });
    });
    if (!missingSet.size) return false;

    await Promise.all(Array.from(missingSet).map((src) => new Promise((resolve) => {
      const probe = new Image();
      probe.decoding = "async";
      const done = (ratio) => {
        if (ratio && Number.isFinite(ratio)) {
          imageRatioCache[src] = Number(ratio.toFixed(3));
        }
        resolve();
      };
      const timer = setTimeout(() => done(null), 1500);
      probe.onload = () => {
        clearTimeout(timer);
        done(probe.naturalHeight > 0 ? probe.naturalWidth / probe.naturalHeight : 1);
      };
      probe.onerror = () => {
        clearTimeout(timer);
        done(null);
      };
      probe.src = src;
    })));
    saveRatioCache();
    return true;
  };

  let cached2dSignature = "";
  let cached2dPlan = []; // Array of { id, spanClass }

  const shuffleArray = (arr) => {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const buildMixed2dPlan = (sourceList) => {
    const list = Array.isArray(sourceList) ? sourceList : [];
    const singles = list.filter((p) => (Array.isArray(p.images) ? p.images.length : 0) <= 1);
    const multis = shuffleArray(list.filter((p) => (Array.isArray(p.images) ? p.images.length : 0) > 1));

    const squares = [];
    const wides = [];
    singles.forEach((p) => {
      const firstSrc = p.images && p.images[0] ? p.images[0].src : "";
      const ratio = imageRatioCache[firstSrc] || 1;
      if (ratio <= 1.22) squares.push(p);
      else wides.push(p);
    });

    const shufSq = shuffleArray(squares);
    const shufWide = shuffleArray(wides);
    const S = shufSq.length;
    const W = shufWide.length;

    // Pick a randomized packing recipe (a = 3-square rows, b = mixed 16:9 + 1:1 rows, c = 2-wide rows)
    let bestRecipes = [];
    let bestWaste = Infinity;
    for (let a = 0; a * 3 <= S; a += 1) {
      for (let b = 0; b <= Math.min(S - 3 * a, W); b += 1) {
        const remS = S - 3 * a - b;
        const c = Math.floor((W - b) / 2);
        const remW = (W - b) - c * 2;
        const waste = remS * 2 + remW * 3;
        if (waste < bestWaste) {
          bestWaste = waste;
          bestRecipes = [{ a, b, c, remS, remW }];
        } else if (waste === bestWaste) {
          bestRecipes.push({ a, b, c, remS, remW });
        }
      }
    }

    const balanced = bestRecipes.filter((r) => r.a > 0 && r.b > 0);
    const pool = balanced.length ? balanced : bestRecipes;
    const recipe = pool[Math.floor(Math.random() * pool.length)] || { a: 0, b: 0, c: 0, remS: S, remW: W };

    let sqIdx = 0;
    let wideIdx = 0;
    const takeSq = () => shufSq[sqIdx++];
    const takeWide = () => shufWide[wideIdx++];
    const rows = [];

    for (let i = 0; i < recipe.a; i += 1) {
      rows.push([
        { id: takeSq().id, spanClass: "span-2" },
        { id: takeSq().id, spanClass: "span-2" },
        { id: takeSq().id, spanClass: "span-2" }
      ]);
    }

    for (let i = 0; i < recipe.b; i += 1) {
      const sqFirst = Math.random() < 0.5;
      const sqItem = { id: takeSq().id, spanClass: "span-2" };
      const wideItem = { id: takeWide().id, spanClass: "span-4" };
      rows.push(sqFirst ? [sqItem, wideItem] : [wideItem, sqItem]);
    }

    for (let i = 0; i < recipe.c; i += 1) {
      rows.push([
        { id: takeWide().id, spanClass: "span-3" },
        { id: takeWide().id, spanClass: "span-3" }
      ]);
    }

    // Leftover single items if any
    const tailRow = [];
    while (sqIdx < S) tailRow.push({ id: takeSq().id, spanClass: recipe.remS === 1 && wideIdx >= W ? "span-3" : "span-2" });
    while (wideIdx < W) tailRow.push({ id: takeWide().id, spanClass: "span-3" });
    if (tailRow.length) rows.push(tailRow);

    const shuffledRows = shuffleArray(rows);
    const totalSlots = shuffledRows.length + 1;
    const pickedSlots = shuffleArray(Array.from({ length: totalSlots }, (_, i) => i));
    const slotBuckets = Array.from({ length: totalSlots }, () => []);

    multis.forEach((m, idx) => {
      const slot = idx < pickedSlots.length ? pickedSlots[idx] : Math.floor(Math.random() * totalSlots);
      slotBuckets[slot].push({ id: m.id, spanClass: "span-6" });
    });

    const plan = [];
    for (let r = 0; r < totalSlots; r += 1) {
      slotBuckets[r].forEach((m) => plan.push(m));
      if (r < shuffledRows.length) {
        shuffledRows[r].forEach((cell) => plan.push(cell));
      }
    }
    return plan;
  };

  const getOrdered2dPlan = (activeList) => {
    const sig = activeList.map((p) => {
      const firstSrc = p.images && p.images[0] ? p.images[0].src : "";
      const ratioKey = imageRatioCache[firstSrc] ? (imageRatioCache[firstSrc] <= 1.22 ? "S" : "W") : "U";
      return `${p.id}:${Array.isArray(p.images) ? p.images.length : 0}:${ratioKey}`;
    }).join("|");

    if (sig !== cached2dSignature) {
      cached2dSignature = sig;
      cached2dPlan = buildMixed2dPlan(activeList);
    }

    const byId = new Map(activeList.map((p) => [p.id, p]));
    return cached2dPlan
      .map((entry) => {
        const proj = byId.get(entry.id);
        return proj ? { proj, spanClass: entry.spanClass } : null;
      })
      .filter(Boolean);
  };

  const render2dGrid = () => {
    if (!gallery2dGrid) return;
    gallery2dGrid.innerHTML = "";
    const gridFrag = document.createDocumentFragment();
    let imgCounter = 0;

    getOrdered2dPlan(projects2d).forEach(({ proj, spanClass }) => {
      const imgs = Array.isArray(proj.images) ? proj.images : [];
      const isSingle = imgs.length <= 1;
      const card = document.createElement("article");
      card.className = isSingle ? `project2d-card is-single ${spanClass}` : "project2d-card is-multi span-6";
      card.setAttribute("data-category", proj.category || "Illustration");

      // Media row: single card fits row cleanly; 2-3 multi-image cards match proportional widths at equal height
      const mediaRow = document.createElement("div");
      const colClass = isSingle ? "cols-1" : imgs.length === 2 ? "cols-2" : imgs.length === 3 ? "cols-3" : "cols-many";
      const useProportional = !isSingle && (imgs.length === 2 || imgs.length === 3);
      mediaRow.className = useProportional
        ? `project2d-media-row ${colClass} is-proportional`
        : `project2d-media-row ${colClass}`;

      imgs.forEach((im, idx) => {
        const tile = document.createElement("div");
        tile.className = "project2d-tile";
        if (useProportional) {
          const r = Math.min(2.1, Math.max(0.65, imageRatioCache[im.src] || 1));
          tile.style.flex = `${r} 1 0%`;
        }
        tile.addEventListener("click", () => {
          openLightbox(im.src, "image", im.caption ? `${proj.title} — ${im.caption}` : `${proj.title} (${idx + 1}/${imgs.length})`);
        });

        const img = document.createElement("img");
        img.src = im.src;
        img.alt = im.caption || `${proj.title} — Image ${idx + 1}`;
        img.loading = imgCounter < 4 ? "eager" : "lazy";
        img.decoding = "async";
        imgCounter += 1;
        tile.appendChild(img);

        if (isOwnerMode && imgs.length > 1) {
          const ctrl = document.createElement("div");
          ctrl.className = "project2d-tile-controls";

          const makeMoveBtn = (label, title, disabled, delta) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "tile-move-btn";
            btn.title = title;
            btn.textContent = label;
            btn.disabled = disabled;
            btn.addEventListener("click", (e) => {
              e.stopPropagation();
              const target = idx + delta;
              if (target < 0 || target >= imgs.length) return;
              const nextImgs = imgs.slice();
              [nextImgs[idx], nextImgs[target]] = [nextImgs[target], nextImgs[idx]];
              const nextList = projects2d.map((p) => (p.id === proj.id ? { ...p, images: nextImgs } : p));
              if (persist2dProjects) persist2dProjects(nextList, `Updated image order in "${proj.title}"`);
            });
            return btn;
          };

          ctrl.appendChild(makeMoveBtn("←", "Move image left", idx === 0, -1));
          ctrl.appendChild(makeMoveBtn("→", "Move image right", idx === imgs.length - 1, 1));
          tile.appendChild(ctrl);
        }

        if (im.caption) {
          const cap = document.createElement("div");
          cap.className = "project2d-tile-cap";
          cap.textContent = im.caption;
          tile.appendChild(cap);
        }

        mediaRow.appendChild(tile);
      });

      card.appendChild(mediaRow);

      // Bottom: Title + Software pills in the same line, then Description underneath
      const foot = document.createElement("div");
      foot.className = "project2d-foot";

      const titleRow = document.createElement("div");
      titleRow.className = "project2d-title-row";

      const h3 = document.createElement("h3");
      h3.textContent = proj.title;
      titleRow.appendChild(h3);

      const toolsWrap = document.createElement("div");
      toolsWrap.className = "project2d-tools";

      appendToolPills(toolsWrap, proj.tools);

      if (proj.link) {
        const ext = document.createElement("a");
        ext.href = proj.link;
        ext.target = "_blank";
        ext.rel = "noopener noreferrer";
        ext.className = "btn btn-sm btn-ghost";
        ext.textContent = "Post ↗";
        toolsWrap.appendChild(ext);
      }

      if (toolsWrap.childElementCount > 0) {
        titleRow.appendChild(toolsWrap);
      }

      foot.appendChild(titleRow);

      if (proj.description) {
        const desc = document.createElement("p");
        desc.className = "project2d-desc";
        desc.textContent = proj.description;
        foot.appendChild(desc);
      }

      card.appendChild(foot);
      gridFrag.appendChild(card);
    });

    gallery2dGrid.appendChild(gridFrag);
    if (window.registerPortfolioMotion) window.registerPortfolioMotion(gallery2dGrid);
    applyFilter(activeCategoryFilter);
  };

  if (gallery2dGrid) {
    render2dGrid();
    const hasUncached = projects2d.some((p) =>
      (Array.isArray(p.images) ? p.images : []).some((im) => im && im.src && !imageRatioCache[im.src])
    );
    if (hasUncached) {
      measureMissingImageRatios(projects2d).then((updated) => {
        if (updated) {
          cached2dSignature = "";
          render2dGrid();
        }
      });
    }

    document.querySelectorAll("[data-close-v2d]").forEach((btn) => {
      btn.addEventListener("click", close2dViewer);
    });

    const v2dPrev = document.getElementById("v2dPrevBtn");
    const v2dNext = document.getElementById("v2dNextBtn");
    if (v2dPrev) v2dPrev.addEventListener("click", () => step2dProject(-1));
    if (v2dNext) v2dNext.addEventListener("click", () => step2dProject(1));

    // Owner-only local upload studio UI hooks (isOwnerMode hoisted above)

    const openStudioBtn = document.getElementById("openStudio2dBtn");
    const emptyStudioBtn = document.getElementById("emptyStudioBtn");
    const footerStudioBtn = document.getElementById("footerStudioBtn");
    const studioForm = document.getElementById("studio2dForm");
    const targetModeSelect = document.getElementById("stTargetMode");
    const categoryInput = document.getElementById("stCategory");
    const titleInput = document.getElementById("stTitle");
    const descInput = document.getElementById("stDescription");
    const toolsInput = document.getElementById("stTools");
    const linkInput = document.getElementById("stLink");
    const fileInput = document.getElementById("stFileInput");
    const imagesListEl = document.getElementById("stImagesList");
    const existingListEl = document.getElementById("stExistingList");
    const statusEl = document.getElementById("studioStatus");
    const exportBtn = document.getElementById("stExportBtn");

    let draftImages = [];
    let dragImgIdx = -1;

    const renderDraftImages = () => {
      if (!imagesListEl) return;
      imagesListEl.innerHTML = "";
      const listFrag = document.createDocumentFragment();
      draftImages.forEach((im, idx) => {
        const row = document.createElement("div");
        row.className = "studio-img-item";
        row.draggable = true;

        row.addEventListener("dragstart", (e) => {
          dragImgIdx = idx;
          row.classList.add("is-dragging");
          if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        });
        row.addEventListener("dragend", () => {
          dragImgIdx = -1;
          row.classList.remove("is-dragging");
          imagesListEl.querySelectorAll(".is-dragover").forEach((el) => el.classList.remove("is-dragover"));
        });
        row.addEventListener("dragover", (e) => {
          e.preventDefault();
          if (dragImgIdx !== -1 && dragImgIdx !== idx) {
            row.classList.add("is-dragover");
          }
        });
        row.addEventListener("dragleave", () => {
          row.classList.remove("is-dragover");
        });
        row.addEventListener("drop", (e) => {
          e.preventDefault();
          row.classList.remove("is-dragover");
          if (dragImgIdx === -1 || dragImgIdx === idx) return;
          const [moved] = draftImages.splice(dragImgIdx, 1);
          draftImages.splice(idx, 0, moved);
          dragImgIdx = -1;
          renderDraftImages();
        });

        const handle = document.createElement("span");
        handle.className = "studio-drag-handle";
        handle.title = "Drag to reorder";
        handle.textContent = `⋮⋮ ${idx + 1}`;

        const thumb = document.createElement("img");
        thumb.src = im.dataUrl || im.src;
        thumb.alt = `Image ${idx + 1}`;
        thumb.decoding = "async";

        const capInput = document.createElement("input");
        capInput.type = "text";
        capInput.className = "studio-input";
        capInput.placeholder = `Description / caption for image ${idx + 1}...`;
        capInput.value = im.caption || "";
        capInput.addEventListener("input", () => {
          draftImages[idx].caption = capInput.value;
        });
        capInput.addEventListener("focus", () => { row.draggable = false; });
        capInput.addEventListener("blur", () => { row.draggable = true; });

        const actions = document.createElement("div");
        actions.className = "studio-img-actions";

        const makeStepBtn = (label, title, disabled, delta) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "copy-btn";
          btn.title = title;
          btn.textContent = label;
          btn.disabled = disabled;
          btn.addEventListener("click", () => {
            const target = idx + delta;
            if (target < 0 || target >= draftImages.length) return;
            [draftImages[idx], draftImages[target]] = [draftImages[target], draftImages[idx]];
            renderDraftImages();
          });
          return btn;
        };

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "copy-btn";
        delBtn.textContent = "Remove";
        delBtn.addEventListener("click", () => {
          draftImages.splice(idx, 1);
          renderDraftImages();
        });

        actions.appendChild(makeStepBtn("↑", "Move up / left", idx === 0, -1));
        actions.appendChild(makeStepBtn("↓", "Move down / right", idx === draftImages.length - 1, 1));
        actions.appendChild(delBtn);

        row.appendChild(handle);
        row.appendChild(thumb);
        row.appendChild(capInput);
        row.appendChild(actions);
        listFrag.appendChild(row);
      });
      imagesListEl.appendChild(listFrag);
    };

    const loadProjectIntoForm = (projId) => {
      if (!targetModeSelect) return;
      if (projId === "__new__") {
        targetModeSelect.value = "__new__";
        if (titleInput) titleInput.value = "";
        if (descInput) descInput.value = "";
        if (toolsInput) toolsInput.value = "Photoshop, Krita";
        if (linkInput) linkInput.value = "";
        if (categoryInput) categoryInput.value = "Illustration";
        draftImages = [];
        renderDraftImages();
        return;
      }

      const found = projects2d.find((p) => p.id === projId);
      if (!found) return;
      targetModeSelect.value = found.id;
      if (titleInput) titleInput.value = found.title || "";
      if (descInput) descInput.value = found.description || "";
      if (toolsInput) toolsInput.value = found.tools || "Photoshop, Krita";
      if (linkInput) linkInput.value = found.link || "";
      if (categoryInput) categoryInput.value = found.category || "Illustration";
      draftImages = (found.images || []).map((im) => ({
        src: im.src,
        caption: im.caption || ""
      }));
      renderDraftImages();
    };

    persist2dProjects = async (nextList, messageText) => {
      try {
        const res = await fetch("/api/2d-projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projects: nextList })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || "Save failed");
        projects2d = data.projects;
        window.PROJECTS_2D = projects2d;
        await measureMissingImageRatios(projects2d);
        render2dGrid();
        refreshStudioLists();
        if (statusEl) statusEl.textContent = messageText || "Saved to 2d_works/!";
        return true;
      } catch (err) {
        projects2d = nextList;
        window.PROJECTS_2D = projects2d;
        await measureMissingImageRatios(projects2d);
        render2dGrid();
        refreshStudioLists();
        if (statusEl) statusEl.textContent = "Preview updated (use Export projects_2d.js if offline)";
        return false;
      }
    };

    const refreshStudioLists = () => {
      if (targetModeSelect) {
        const currentVal = targetModeSelect.value;
        targetModeSelect.innerHTML = '<option value="__new__">+ Create New 2D Project</option>';
        projects2d.forEach((p) => {
          const opt = document.createElement("option");
          opt.value = p.id;
          opt.textContent = `Edit / Add Images: ${p.title}`;
          targetModeSelect.appendChild(opt);
        });
        if ([...targetModeSelect.options].some((o) => o.value === currentVal)) {
          targetModeSelect.value = currentVal;
        }
      }

      if (existingListEl) {
        existingListEl.innerHTML = "";
        if (!projects2d.length) {
          existingListEl.innerHTML = '<div style="font-size: 0.85rem; color: var(--text-muted); padding: 12px; border: 1px dashed var(--border); border-radius: 10px;">No projects yet — upload Project 1 on the left.</div>';
        } else {
          const existingFrag = document.createDocumentFragment();
          projects2d.forEach((p) => {
            const row = document.createElement("div");
            row.className = "studio-existing-row";

            const info = document.createElement("div");
            info.className = "studio-existing-info";
            const t = document.createElement("div");
            t.className = "studio-existing-title";
            t.textContent = p.title;
            const m = document.createElement("div");
            m.className = "studio-existing-meta";
            const count = (p.images || []).length;
            m.textContent = `${p.category} · ${count} ${count === 1 ? "image" : "images"}`;
            info.appendChild(t);
            info.appendChild(m);

            const actions = document.createElement("div");
            actions.style.display = "flex";
            actions.style.gap = "6px";

            const editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "copy-btn";
            editBtn.textContent = "Edit";
            editBtn.addEventListener("click", () => loadProjectIntoForm(p.id));

            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "copy-btn";
            delBtn.textContent = "Delete";
            delBtn.addEventListener("click", () => {
              const next = projects2d.filter((x) => x.id !== p.id);
              persist2dProjects(next, `Deleted "${p.title}"`).then(() => {
                if (targetModeSelect && targetModeSelect.value === p.id) {
                  loadProjectIntoForm("__new__");
                }
              });
            });

            actions.appendChild(editBtn);
            actions.appendChild(delBtn);
            row.appendChild(info);
            row.appendChild(actions);
            existingFrag.appendChild(row);
          });
          existingListEl.appendChild(existingFrag);
        }
      }
    };

    const openStudio = () => {
      if (!studio2d) return;
      refreshStudioLists();
      if (titleInput && !titleInput.value) {
        titleInput.placeholder = `Project ${projects2d.length + 1} — Title of the Project`;
      }
      if (statusEl) statusEl.textContent = "";
      openModalEl(studio2d);
    };

    const closeStudio = () => closeModalEl(studio2d);

    if (isOwnerMode) {
      if (openStudioBtn) openStudioBtn.style.display = "inline-flex";
      if (emptyStudioBtn) emptyStudioBtn.style.display = "inline-flex";
      if (footerStudioBtn) footerStudioBtn.style.display = "inline-flex";
    }

    if (openStudioBtn) openStudioBtn.addEventListener("click", openStudio);
    if (emptyStudioBtn) emptyStudioBtn.addEventListener("click", openStudio);
    if (footerStudioBtn) footerStudioBtn.addEventListener("click", openStudio);
    document.querySelectorAll("[data-close-studio2d]").forEach((btn) => {
      btn.addEventListener("click", closeStudio);
    });
    if (studio2d) {
      studio2d.addEventListener("click", (e) => {
        if (e.target === studio2d) closeStudio();
      });
    }

    if (targetModeSelect) {
      targetModeSelect.addEventListener("change", () => {
        loadProjectIntoForm(targetModeSelect.value);
      });
    }

    if (fileInput) {
      fileInput.addEventListener("change", () => {
        const files = Array.from(fileInput.files || []);
        files.forEach((file) => {
          const reader = new FileReader();
          reader.onload = () => {
            draftImages.push({
              filename: file.name,
              dataUrl: String(reader.result || ""),
              caption: ""
            });
            renderDraftImages();
          };
          reader.readAsDataURL(file);
        });
        fileInput.value = "";
      });
    }

    if (studioForm) {
      studioForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!draftImages.length) {
          if (statusEl) statusEl.textContent = "Please add at least 1 image.";
          return;
        }
        const mode = targetModeSelect ? targetModeSelect.value : "__new__";
        const title = (titleInput ? titleInput.value : "").trim();
        if (!title) return;

        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
        const today = new Date().toISOString().slice(0, 10);

        const nextProj = {
          id: mode === "__new__" ? `${slug}-${Date.now().toString(36)}` : mode,
          title,
          category: categoryInput ? categoryInput.value : "Illustration",
          description: descInput ? descInput.value.trim() : "",
          tools: toolsInput ? toolsInput.value.trim() : "Photoshop, Krita",
          date: mode === "__new__" ? today : ((projects2d.find((p) => p.id === mode) || {}).date || today),
          link: linkInput ? linkInput.value.trim() : "",
          images: draftImages
        };

        let nextList;
        if (mode === "__new__") {
          nextList = [nextProj, ...projects2d];
        } else {
          nextList = projects2d.map((p) => (p.id === mode ? nextProj : p));
        }

        if (statusEl) statusEl.textContent = "Saving...";
        const ok = await persist2dProjects(nextList, `Saved "${title}"!`);
        if (ok) {
          loadProjectIntoForm("__new__");
        }
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener("click", () => {
        const blob = new Blob([`window.PROJECTS_2D = ${JSON.stringify(projects2d, null, 2)};\n`], { type: "application/javascript" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "projects_2d.js";
        a.click();
        URL.revokeObjectURL(url);
      });
    }
  }

  // 6. Category filter chips (3d-work.html & 2d-work.html)
  const filterButtons = document.querySelectorAll("[data-filter]");
  if (filterButtons.length) {
    filterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        filterButtons.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        applyFilter(btn.getAttribute("data-filter") || "all");
      });
    });

    applyFilter("all");
  }

  // Global keyboard shortcuts (Escape, Left/Right inside ArtStation & 2D viewers)
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (lightbox && lightbox.classList.contains("open")) {
        closeLightbox();
      } else if (gradModal && gradModal.classList.contains("open")) {
        closeGradModal();
      } else if (studio2d && studio2d.classList.contains("open")) {
        closeModalEl(studio2d);
      } else if (viewer2d && viewer2d.classList.contains("open")) {
        close2dViewer();
      } else if (asViewer && asViewer.classList.contains("open")) {
        closeAsViewer(true);
      } else {
        closeCvModal();
      }
    } else if (asViewer && asViewer.classList.contains("open") && (!lightbox || !lightbox.classList.contains("open"))) {
      if (e.key === "ArrowLeft") stepAsProject(-1);
      else if (e.key === "ArrowRight") stepAsProject(1);
    } else if (viewer2d && viewer2d.classList.contains("open") && (!lightbox || !lightbox.classList.contains("open"))) {
      if (e.key === "ArrowLeft") step2dProject(-1);
      else if (e.key === "ArrowRight") step2dProject(1);
    }
  });

  // 7. Copy email buttons
  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.getAttribute("data-copy");
      if (!value || !navigator.clipboard) return;
      navigator.clipboard.writeText(value).then(() => {
        const original = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(() => {
          btn.textContent = original;
        }, 1400);
      }).catch(() => {});
    });
  });

  // 8. Interactive Animations: Scroll Progress, Custom Cursor, Parallax, Spotlight, 3D Tilt, Typewriter & Scroll Reveal
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isFinePointer = window.matchMedia("(pointer: fine)").matches;

  // 8a. Top Scroll Progress Bar & Floating Back-to-Top Button
  const progressBar = document.createElement("div");
  progressBar.className = "scroll-progress";
  progressBar.setAttribute("aria-hidden", "true");
  document.body.appendChild(progressBar);

  const topBtn = document.createElement("button");
  topBtn.type = "button";
  topBtn.className = "floating-top-btn";
  topBtn.setAttribute("aria-label", "Back to top");
  topBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>';
  topBtn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
  });
  document.body.appendChild(topBtn);

  let scrollTicking = false;
  const updateScrollUI = () => {
    scrollTicking = false;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
    progressBar.style.transform = `scaleX(${ratio})`;
    topBtn.classList.toggle("is-visible", window.scrollY > 360);
  };
  window.addEventListener("scroll", () => {
    if (!scrollTicking) {
      scrollTicking = true;
      requestAnimationFrame(updateScrollUI);
    }
  }, { passive: true });
  updateScrollUI();

  // 8b. Hero Typewriter Specialty Loop
  const typewriterEl = document.getElementById("heroTypewriter");
  if (typewriterEl && !prefersReducedMotion) {
    const roles = [
      "3D Artist & Animator",
      "Character & Vehicle Animation",
      "Game Assets & Lookdev",
      "Sculpting, Texturing & Lighting"
    ];
    let roleIdx = 0;
    let charIdx = roles[0].length;
    let deleting = false;
    let pauseTicks = 18;

    setInterval(() => {
      if (document.hidden) return;
      const word = roles[roleIdx];
      if (pauseTicks > 0) {
        pauseTicks -= 1;
        return;
      }
      if (!deleting) {
        charIdx += 1;
        typewriterEl.textContent = word.slice(0, charIdx);
        if (charIdx >= word.length) {
          deleting = true;
          pauseTicks = 24;
        }
      } else {
        charIdx -= 1;
        typewriterEl.textContent = word.slice(0, charIdx);
        if (charIdx <= 0) {
          deleting = false;
          roleIdx = (roleIdx + 1) % roles.length;
          pauseTicks = 5;
        }
      }
    }, 68);
  }

  // 8c. Full-Site Ambient Fireflies & Top-Layer Falling Leaves / Footer Leaf Pile (merged under one lifecycle)
  if (!prefersReducedMotion) {
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    let cachedDocH = Math.max(viewH, document.documentElement.scrollHeight);

    const makeGlowSprite = (innerColor, midColor, outerColor) => {
      const sp = document.createElement("canvas");
      sp.width = 32;
      sp.height = 32;
      const sCtx = sp.getContext("2d");
      const g = sCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, innerColor);
      g.addColorStop(0.35, midColor);
      g.addColorStop(1, outerColor);
      sCtx.fillStyle = g;
      sCtx.fillRect(0, 0, 32, 32);
      return sp;
    };

    const warmSprite = makeGlowSprite("rgba(254, 240, 138, 1)", "rgba(245, 158, 11, 0.55)", "rgba(245, 158, 11, 0)");
    const sageSprite = makeGlowSprite("rgba(217, 249, 157, 0.9)", "rgba(163, 193, 138, 0.45)", "rgba(163, 193, 138, 0)");

    const fireflyCanvas = document.createElement("canvas");
    fireflyCanvas.className = "bg-fireflies-canvas";
    fireflyCanvas.setAttribute("aria-hidden", "true");
    document.body.insertBefore(fireflyCanvas, document.body.firstChild);

    const ctx = fireflyCanvas.getContext("2d");
    const fireflies = [];
    let fireflyRaf = 0;

    const leafCanvas = document.createElement("canvas");
    leafCanvas.className = "falling-leaves-canvas";
    leafCanvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(leafCanvas);

    const lCtx = leafCanvas.getContext("2d");
    const leafColors = [
      "rgba(163, 193, 138, 0.56)",
      "rgba(130, 162, 102, 0.54)",
      "rgba(96, 128, 72, 0.58)",
      "rgba(245, 158, 11, 0.48)",
      "rgba(217, 119, 6, 0.46)"
    ];
    const leaves = [];
    const sparks = [];
    const PILE_BINS = 36;
    const pileBins = new Float32Array(PILE_BINS);
    let leafRaf = 0;

    const refreshLayoutMetrics = () => {
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      cachedDocH = Math.max(viewH, document.documentElement.scrollHeight);
    };
    const maxSettledCount = () => (viewW < 720 ? 20 : 38);
    const totalLeafCount = () => (viewW < 720 ? 24 : 45);

    const getBinIdx = (x) => {
      const vw = Math.max(1, viewW);
      return Math.max(0, Math.min(PILE_BINS - 1, Math.floor((x / vw) * PILE_BINS)));
    };

    const rebuildPileBins = () => {
      pileBins.fill(0);
      for (let i = 0; i < leaves.length; i += 1) {
        const lf = leaves[i];
        if (!lf.settled || lf.fadingOut) continue;
        const b = getBinIdx(lf.x);
        const add = Math.min(28, pileBins[b] + 2.8);
        pileBins[b] = add;
        lf.restOffset = add;
      }
    };

    const resizeCanvases = () => {
      refreshLayoutMetrics();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(1, Math.floor(viewW * dpr));
      const ch = Math.max(1, Math.floor(viewH * dpr));

      fireflyCanvas.width = cw;
      fireflyCanvas.height = ch;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      leafCanvas.width = cw;
      leafCanvas.height = ch;
      lCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      for (let i = 0; i < leaves.length; i += 1) {
        const lf = leaves[i];
        if (lf.settled) {
          lf.x = Math.min(viewW - 10, Math.max(10, lf.x));
          lf.y = cachedDocH - 6 - (lf.restOffset || 0);
        }
      }
    };

    const seedFireflies = () => {
      fireflies.length = 0;
      const count = viewW < 720 ? 18 : 34;
      for (let i = 0; i < count; i += 1) {
        fireflies.push({
          x: Math.random() * viewW,
          y: Math.random() * viewH,
          r: 1.3 + Math.random() * 2.1,
          angle: Math.random() * Math.PI * 2,
          speed: 0.22 + Math.random() * 0.38,
          phase: Math.random() * Math.PI * 2,
          pulseSpeed: 0.018 + Math.random() * 0.024,
          baseAlpha: 0.32 + Math.random() * 0.52,
          sprite: Math.random() < 0.72 ? warmSprite : sageSprite
        });
      }
    };

    let ffTick = 0;
    const drawFireflies = () => {
      if (document.hidden) {
        fireflyRaf = 0;
        return;
      }
      ffTick += 1;
      ctx.clearRect(0, 0, viewW, viewH);

      for (let i = 0; i < fireflies.length; i += 1) {
        const f = fireflies[i];
        f.angle += (Math.random() - 0.5) * 0.09;
        f.x += Math.cos(f.angle) * f.speed;
        f.y += Math.sin(f.angle) * f.speed - 0.08;
        if (f.x < -16) f.x = viewW + 16;
        else if (f.x > viewW + 16) f.x = -16;
        if (f.y < -16) f.y = viewH + 16;
        else if (f.y > viewH + 16) f.y = -16;

        const glowWave = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(ffTick * f.pulseSpeed + f.phase));
        const haloR = f.r * 5.2;
        ctx.globalAlpha = f.baseAlpha * glowWave;
        ctx.drawImage(f.sprite, f.x - haloR, f.y - haloR, haloR * 2, haloR * 2);
      }
      ctx.globalAlpha = 1;

      fireflyRaf = requestAnimationFrame(drawFireflies);
    };

    const makeLeaf = (mode = "top", role = "ambient") => {
      const scrollY = window.scrollY;
      const baseVy = role === "pile" ? 1.05 + Math.random() * 0.75 : 0.55 + Math.random() * 0.65;
      let y = scrollY - 18 - Math.random() * 80;
      if (mode === "settled") {
        y = cachedDocH - 6;
      } else if (mode === "pileReplenish") {
        y = Math.max(0, cachedDocH - viewH - 18 - Math.random() * Math.min(220, viewH * 0.3));
      } else if (mode === "mid") {
        y = scrollY + Math.random() * viewH;
      }
      return {
        role,
        x: Math.random() * Math.max(1, viewW - 24) + 12,
        y,
        size: 6.5 + Math.random() * 6.5,
        baseVy,
        vy: baseVy,
        vx: (Math.random() - 0.5) * 0.35,
        swayAmp: 0.38 + Math.random() * 0.68,
        swayFreq: 0.014 + Math.random() * 0.014,
        phase: Math.random() * Math.PI * 2,
        rot: mode === "settled" ? Math.PI * 0.5 + (Math.random() - 0.5) * 0.95 : Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.025,
        color: leafColors[Math.floor(Math.random() * leafColors.length)],
        settled: mode === "settled",
        settledAge: 0,
        restOffset: 0,
        alpha: 1,
        fadingOut: false,
        burning: false,
        burn: 0,
        burnDelay: 0
      };
    };

    const seedLeaves = () => {
      leaves.length = 0;
      const total = totalLeafCount();
      const initialPile = maxSettledCount();
      for (let i = 0; i < total; i += 1) {
        leaves.push(i < initialPile ? makeLeaf("settled", "pile") : makeLeaf("mid", "ambient"));
      }
      rebuildPileBins();
      for (let i = 0; i < leaves.length; i += 1) {
        if (leaves[i].settled) leaves[i].y = cachedDocH - 6 - leaves[i].restOffset;
      }
    };

    const emitSparks = (x, y, count) => {
      for (let i = 0; i < count; i += 1) {
        if (sparks.length >= 90) sparks.shift();
        sparks.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 1.8,
          vy: -1.1 - Math.random() * 2.2,
          r: 1.1 + Math.random() * 1.9,
          life: 1,
          decay: 0.02 + Math.random() * 0.025
        });
      }
    };

    const drawLeaf = (lf, screenY) => {
      if (lf.alpha <= 0.01) return;
      lCtx.save();
      lCtx.globalAlpha = lf.alpha;
      lCtx.translate(lf.x, screenY);
      lCtx.rotate(lf.rot);
      lCtx.beginPath();
      const s = lf.burning && lf.burn > 0 ? lf.size * Math.max(0.35, 1 - lf.burn * 0.55) : lf.size;
      lCtx.moveTo(0, -s);
      lCtx.quadraticCurveTo(s * 0.95, -s * 0.15, 0, s);
      lCtx.quadraticCurveTo(-s * 0.95, -s * 0.15, 0, -s);
      if (lf.burning && lf.burn > 0) {
        lCtx.fillStyle = lf.burn < 0.35 ? "rgba(234, 88, 12, 0.9)" : "rgba(38, 24, 18, 0.85)";
        lCtx.fill();
        lCtx.strokeStyle = `rgba(253, 224, 71, ${Math.max(0, 1 - lf.burn)})`;
        lCtx.lineWidth = 1.6;
        lCtx.stroke();
      } else {
        lCtx.fillStyle = lf.color;
        lCtx.fill();
        lCtx.beginPath();
        lCtx.moveTo(0, -s * 0.75);
        lCtx.lineTo(0, s * 0.75);
        lCtx.strokeStyle = "rgba(9, 12, 8, 0.35)";
        lCtx.lineWidth = 0.8;
        lCtx.stroke();
      }
      lCtx.restore();
    };

    // Click with the flame torch to burn leaves in the pile (or nearby mid-air leaves)
    document.addEventListener("click", (e) => {
      if (e.target instanceof Element && e.target.closest("a, button, input, textarea, select")) return;
      const clickX = e.clientX;
      const clickDocY = e.clientY + window.scrollY;
      let litAny = false;

      for (let i = 0; i < leaves.length; i += 1) {
        const lf = leaves[i];
        if (lf.burning) continue;
        const dist = Math.hypot(lf.x - clickX, lf.y - clickDocY);
        const radius = lf.settled ? 95 : 58;
        if (dist <= radius) {
          lf.burning = true;
          lf.burn = 0;
          lf.burnDelay = Math.floor(dist * 0.12);
          litAny = true;
        }
      }

      if (litAny) {
        emitSparks(clickX, clickDocY, 12);
      }
    });

    // React to page scrolling: kick footer leaf pile on speed scroll & add wind drift
    let lastScrollY = window.scrollY;
    window.addEventListener("scroll", () => {
      const curY = window.scrollY;
      const dy = curY - lastScrollY;
      lastScrollY = curY;
      if (!dy) return;

      const speed = Math.abs(dy);
      let pileChanged = false;

      for (let i = 0; i < leaves.length; i += 1) {
        const lf = leaves[i];
        if (lf.settled) {
          if (speed > 7 && (speed > 22 || Math.random() < Math.min(0.85, speed / 30))) {
            const kick = Math.min(11, 2.5 + speed * 0.15) * (0.65 + Math.random() * 0.75);
            lf.settled = false;
            lf.fadingOut = false;
            lf.alpha = 1;
            lf.vy = -kick;
            lf.vx += (Math.random() - 0.5) * Math.min(5.5, 1.4 + speed * 0.08);
            lf.spin = (Math.random() - 0.5) * 0.22;
            lf.y -= 4;
            pileChanged = true;
          }
        } else {
          lf.vx += (Math.random() - 0.5) * Math.min(1.2, speed * 0.025);
          if (lf.role === "ambient") {
            if (lf.y < curY - 90) {
              lf.y = curY + viewH + 10 + Math.random() * 40;
            } else if (lf.y > curY + viewH + 60 && curY + viewH < cachedDocH - 40) {
              lf.y = curY - 18 - Math.random() * 60;
            }
          }
        }
      }

      if (pileChanged) rebuildPileBins();
    }, { passive: true });

    let leafTick = 0;
    const animateLeaves = () => {
      if (document.hidden) {
        leafRaf = 0;
        return;
      }
      leafTick += 1;
      if (leafTick % 45 === 0) {
        cachedDocH = Math.max(viewH, document.documentElement.scrollHeight);
      }
      const scrollY = window.scrollY;
      const docH = cachedDocH;
      lCtx.clearRect(0, 0, viewW, viewH);

      let settledCount = 0;
      let oldestSettled = null;
      let needsRebuild = false;

      for (let idx = 0; idx < leaves.length; idx += 1) {
        const lf = leaves[idx];
        if (lf.burning) {
          if (lf.burnDelay > 0) {
            lf.burnDelay -= 1;
          } else {
            lf.burn += 0.025;
            lf.alpha = Math.max(0, 1 - lf.burn * 1.05);
            if (lf.burn < 0.7 && Math.random() < 0.35) {
              emitSparks(lf.x, lf.y, 1);
            }
            if (lf.burn >= 1) {
              leaves[idx] = makeLeaf(lf.role === "pile" ? "pileReplenish" : "top", lf.role);
              needsRebuild = true;
              continue;
            }
          }
        }
        if (lf.settled) {
          if (lf.role === "pile" && !lf.fadingOut && !lf.burning) {
            settledCount += 1;
            if (!oldestSettled || lf.settledAge > oldestSettled.settledAge) {
              oldestSettled = lf;
            }
          }
          lf.settledAge += 1;
          lf.y = docH - 6 - lf.restOffset;
          if (lf.fadingOut && !lf.burning) {
            lf.alpha -= lf.role === "ambient" ? 0.025 : 0.035;
            if (lf.alpha <= 0) {
              leaves[idx] = makeLeaf(lf.role === "pile" ? "pileReplenish" : "top", lf.role);
              needsRebuild = true;
              continue;
            }
          }
        } else {
          if (lf.alpha < 1 && !lf.burning) {
            lf.alpha = Math.min(1, lf.alpha + 0.06);
          }
          if (lf.vy < lf.baseVy) {
            lf.vy = Math.min(lf.baseVy, lf.vy + 0.16);
          } else {
            lf.vy += (lf.baseVy - lf.vy) * 0.05;
          }
          lf.vx *= 0.985;
          lf.spin *= 0.98;

          lf.x += lf.vx + Math.sin(leafTick * lf.swayFreq + lf.phase) * lf.swayAmp;
          lf.y += lf.vy;
          lf.rot += lf.spin + Math.cos(leafTick * lf.swayFreq + lf.phase) * 0.01;

          if (lf.x < -30) lf.x = viewW + 20;
          else if (lf.x > viewW + 30) lf.x = -20;

          const bin = getBinIdx(lf.x);
          const floorDocY = docH - 6 - Math.min(28, pileBins[bin] || 0);
          if (lf.y >= floorDocY && lf.vy > 0) {
            lf.settled = true;
            lf.settledAge = 0;
            lf.vx = 0;
            lf.vy = lf.baseVy;
            lf.rot = Math.PI * 0.5 + (Math.random() - 0.5) * 0.95;
            if (lf.role === "pile") {
              pileBins[bin] = Math.min(28, (pileBins[bin] || 0) + 2.8);
              lf.restOffset = pileBins[bin];
            } else {
              lf.restOffset = Math.min(28, pileBins[bin] || 0);
              lf.fadingOut = true;
            }
            lf.y = docH - 6 - lf.restOffset;
          } else if (lf.role === "ambient" && lf.y - scrollY > viewH + 35 && scrollY + viewH < docH - 60) {
            // Recycle mid-page ambient leaves back to viewport top without blocking pile replenishment
            lf.y = scrollY - 18 - Math.random() * 50;
            lf.x = Math.random() * Math.max(1, viewW - 24) + 12;
          }
        }

        const screenY = lf.y - scrollY;
        if (screenY >= -32 && screenY <= viewH + 32) {
          drawLeaf(leaves[idx], screenY);
        }
      }

      if (settledCount > maxSettledCount() && oldestSettled) {
        oldestSettled.fadingOut = true;
      }
      if (needsRebuild) rebuildPileBins();

      // Rising ember sparks from burning leaves (no save/restore needed per spark)
      if (sparks.length) {
        for (let i = sparks.length - 1; i >= 0; i -= 1) {
          const sp = sparks[i];
          sp.x += sp.vx + Math.sin(leafTick * 0.1 + i) * 0.25;
          sp.y += sp.vy;
          sp.vy *= 0.985;
          sp.life -= sp.decay;
          if (sp.life <= 0) {
            sparks.splice(i, 1);
            continue;
          }
          const sy = sp.y - scrollY;
          if (sy < -20 || sy > viewH + 20) continue;
          lCtx.globalAlpha = sp.life;
          lCtx.beginPath();
          lCtx.arc(sp.x, sy, sp.r, 0, Math.PI * 2);
          lCtx.fillStyle = sp.life > 0.5 ? "#fde047" : "#f97316";
          lCtx.fill();
        }
        lCtx.globalAlpha = 1;
      }

      leafRaf = requestAnimationFrame(animateLeaves);
    };

    resizeCanvases();
    seedFireflies();
    seedLeaves();
    drawFireflies();
    animateLeaves();

    window.addEventListener("load", () => {
      refreshLayoutMetrics();
      rebuildPileBins();
      resizeCanvases();
    }, { passive: true });
    window.addEventListener("resize", () => {
      resizeCanvases();
      seedFireflies();
      rebuildPileBins();
    }, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        if (!fireflyRaf) drawFireflies();
        if (!leafRaf) animateLeaves();
      }
    });
  }

  // 8d. Animated Flame Torch Cursor, Card Mouse Spotlight, 3D Tilt & Magnetic Buttons
  if (isFinePointer && !prefersReducedMotion) {
    document.documentElement.classList.add("has-torch-cursor");
    const cursor = document.createElement("div");
    cursor.className = "custom-cursor";
    cursor.setAttribute("aria-hidden", "true");
    cursor.innerHTML = `
      <svg viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="torchWood" x1="12" y1="19" x2="26" y2="41" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#8b5a2b"/>
            <stop offset="100%" stop-color="#4a2c12"/>
          </linearGradient>
          <linearGradient id="flameOuter" x1="12" y1="2" x2="12" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fbbf24"/>
            <stop offset="55%" stop-color="#f97316"/>
            <stop offset="100%" stop-color="#dc2626"/>
          </linearGradient>
        </defs>
        <!-- Wooden Torch Handle angled like a handheld cursor -->
        <path d="M13 19 L25 39 L21.5 41 L9.5 21 Z" fill="url(#torchWood)" stroke="#2b1808" stroke-width="1"/>
        <ellipse cx="11.5" cy="19.5" rx="4.5" ry="2.4" transform="rotate(-28 11.5 19.5)" fill="#5c3a1a" stroke="#f59e0b" stroke-opacity="0.45" stroke-width="0.9"/>
        <!-- Animated Layered Flame -->
        <g class="torch-flame">
          <path d="M12 2 C15.8 7.5 18.2 12.2 16.5 16.4 C15.2 19.2 13.4 20.2 11.5 20.2 C8.5 20.2 6.8 17.8 6.8 14.5 C6.8 10.6 9.2 6.2 12 2 Z" fill="url(#flameOuter)"/>
          <path d="M12 6.5 C14.3 10.2 15.2 13.5 14 16.4 C13.2 18.2 12.2 18.8 11.2 18.8 C9.4 18.8 8.4 17.1 8.4 14.9 C8.4 12.2 10 9.1 12 6.5 Z" fill="#fde047"/>
          <path d="M11.8 11.2 C12.9 13.2 13.2 15.2 12.4 16.8 C11.9 17.6 11.1 17.8 10.5 17.2 C9.7 16.4 9.8 14.2 11.8 11.2 Z" fill="#fffbeb"/>
        </g>
      </svg>
    `;
    document.body.appendChild(cursor);

    let lastX = -100;
    let lastY = -100;
    let swayTimer = 0;
    let cursorVisible = false;
    let cursorActive = false;

    document.addEventListener("mousemove", (e) => {
      const dx = lastX === -100 ? 0 : e.clientX - lastX;
      lastX = e.clientX;
      lastY = e.clientY;
      const sway = Math.max(-10, Math.min(10, dx * 0.4));

      cursor.style.transform = `translate3d(${lastX - 12}px, ${lastY - 3}px, 0) rotate(${sway.toFixed(1)}deg)`;
      if (!cursorVisible) {
        cursorVisible = true;
        cursor.classList.add("is-visible");
      }

      const target = e.target instanceof Element ? e.target : null;
      const nextActive = Boolean(target && target.closest("a, button, [data-open-graduation], .project2d-tile, .gallery-thumb, .cycle-card"));
      if (nextActive !== cursorActive) {
        cursorActive = nextActive;
        cursor.classList.toggle("is-active", cursorActive);
      }

      if (swayTimer) clearTimeout(swayTimer);
      swayTimer = setTimeout(() => {
        cursor.style.transform = `translate3d(${lastX - 12}px, ${lastY - 3}px, 0) rotate(0deg)`;
      }, 90);

      const spotCard = target && target.closest("[data-spotlight]");
      if (spotCard) {
        const rect = spotCard.getBoundingClientRect();
        spotCard.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        spotCard.style.setProperty("--my", `${e.clientY - rect.top}px`);
      }
    }, { passive: true });

    document.addEventListener("mouseleave", () => {
      cursorVisible = false;
      cursor.classList.remove("is-visible");
    });

    // Subtle 3D tilt on Hero portrait & showcase cards + magnetic pull on primary buttons
    const bindTiltAndMagnet = (scope = document) => {
      scope.querySelectorAll(".hero-portrait-card, .showcase-tile").forEach((el) => {
        if (el.dataset.tiltBound === "1") return;
        el.dataset.tiltBound = "1";
        el.addEventListener("animationend", () => {
          el.style.animation = "none";
        }, { once: true });
        el.addEventListener("mousemove", (e) => {
          const r = el.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width - 0.5;
          const py = (e.clientY - r.top) / r.height - 0.5;
          el.style.transform = `perspective(900px) rotateX(${(-py * 5.5).toFixed(2)}deg) rotateY(${(px * 5.5).toFixed(2)}deg) translateY(-3px)`;
        });
        el.addEventListener("mouseleave", () => {
          el.style.transform = "";
        });
      });

      scope.querySelectorAll(".btn-primary, .floating-top-btn").forEach((btn) => {
        if (btn.dataset.magBound === "1") return;
        btn.dataset.magBound = "1";
        btn.addEventListener("mousemove", (e) => {
          const r = btn.getBoundingClientRect();
          const dx = ((e.clientX - r.left) / r.width - 0.5) * 10;
          const dy = ((e.clientY - r.top) / r.height - 0.5) * 8;
          btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        });
        btn.addEventListener("mouseleave", () => {
          btn.style.transform = "";
        });
      });
    };
    bindTiltAndMagnet(document);
  }

  // 8e. Scroll-Spy Navbar on Home Page
  const navSectionLinks = Array.from(document.querySelectorAll('#navLinks a[href^="#"]'));
  if (navSectionLinks.length && "IntersectionObserver" in window) {
    const sections = navSectionLinks
      .map((a) => {
        const hash = a.getAttribute("href");
        const target = hash === "#top" ? document.querySelector(".hero-stage") : document.getElementById(hash.slice(1));
        if (target) target.dataset.spyHash = hash;
        return target;
      })
      .filter(Boolean);
    if (sections.length) {
      const spyObs = new IntersectionObserver((entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        const activeHash = visible.target.dataset.spyHash;
        navSectionLinks.forEach((a) => {
          a.classList.toggle("active", a.getAttribute("href") === activeHash);
        });
      }, { rootMargin: "-35% 0px -45% 0px", threshold: [0.1, 0.35, 0.65] });
      sections.forEach((sec) => spyObs.observe(sec));
    }
  }

  // 8f. Spotlight + Scroll-Reveal Registration (works for static & dynamically rendered cards)
  let revealObserver = null;
  if (!prefersReducedMotion && "IntersectionObserver" in window) {
    document.documentElement.classList.add("has-anim");
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          revealObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: "120px 0px -30px 0px", threshold: 0.05 });
  }

  window.registerPortfolioMotion = (root = document) => {
    const spotlightTargets = root.querySelectorAll(".card, .showcase-tile, .gallery-card, .project2d-card, .reel-card, .cycle-card, .timeline-item, .tool-item, .contact-card");
    spotlightTargets.forEach((el) => el.setAttribute("data-spotlight", "1"));

    if (!revealObserver) return;
    const revealTargets = root.querySelectorAll(".showcase-tile, .gallery-card, .project2d-card, .reel-card, .cycle-card, .timeline-item, .tool-item, .skill-pill, .contact-card, .card");
    revealTargets.forEach((el, idx) => {
      if (el.dataset.revealBound === "1") return;
      el.dataset.revealBound = "1";
      el.setAttribute("data-reveal", "1");
      const delay = (idx % 6) * 45;
      el.style.setProperty("--reveal-delay", `${delay}ms`);
      revealObserver.observe(el);
    });
  };

  window.registerPortfolioMotion(document);
});
