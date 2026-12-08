const ebSlideSupports = function () {
  return navigator.userAgent.indexOf('Opera Mini') === -1 &&
            document.querySelector !== 'undefined' &&
            window.addEventListener !== 'undefined' &&
            window.onhashchange !== 'undefined' &&
            !!Array.prototype.forEach &&
            document.querySelectorAll('.slides')
}

const ebSlidesMoveSummaryMeta = function (slidelines) {
  slidelines.forEach(function (slideline) {
    const summary = slideline.querySelector('.summary')

    let summaryCaption, summarySubCaption, summaryFigureSource

    // You choose: use the title or the caption for the summary
    const summaryUseTitle = false
    if (summaryUseTitle === true) {
      // get the summary's .title, .caption and .figure-source
      summaryCaption = summary.querySelector('.title')
      summarySubCaption = summary.querySelector('.caption')
      summaryFigureSource = summary.querySelector('.figure-source')
    } else {
      // get the summary's .caption and .figure-source
      summaryCaption = summary.querySelector('.caption')
      summarySubCaption = ''
      summaryFigureSource = summary.querySelector('.figure-source')
    }

    // create a new div to put them in
    const summaryMeta = document.createElement('div')
    summaryMeta.classList.add('figure-summary-meta')

    // If they exist, move them both to after the slideline
    // (To put the caption and source somewhere else,
    // move them using insertAdjacentHTML, which takes
    // beforebegin, afterbegin, beforeend, or afterend as params.)
    if (summaryCaption !== null && summaryCaption !== '') {
      summaryMeta.insertAdjacentHTML('beforeend', summaryCaption.outerHTML)
    }
    if (summarySubCaption !== null && summarySubCaption !== '') {
      summaryMeta.insertAdjacentHTML('beforeend', summarySubCaption.outerHTML)
    }
    if (summaryFigureSource !== null && summaryFigureSource !== '') {
      summaryMeta.insertAdjacentHTML('beforeend', summaryFigureSource.outerHTML)
    }

    // Put the summary meta at the end of the slideline
    slideline.insertAdjacentHTML('beforeend', summaryMeta.outerHTML)

    // Older HTML may still put the fragment ID on the summary figure.
    if (summary.id) slideline.id = summary.id

    // remove the summary figure
    slideline.removeChild(summary)
  })

  window.dispatchEvent(new CustomEvent('eb-slides-summary-meta-moved'))
}

function ebTruncateText (text, maxLength) {
  let string = text
  if (string.length > maxLength) {
    string = string.substring(0, maxLength) + '…'
  }
  return string
}

const ebSlidesBuildNav = function (slidelines) {
  slidelines.forEach(function (slideline) {
    // get all the figures
    const figures = slideline.querySelectorAll('.figure')
    const figuresCount = figures.length

    // make the slide nav
    let slideNavigationInsert = ''
    slideNavigationInsert += '<nav class="nav-slides'
    if (figuresCount > 4) {
      slideNavigationInsert += ' nav-slides-many'
      if (figuresCount > 6) {
        slideNavigationInsert += ' nav-slides-many-many'
      }
    }
    slideNavigationInsert += '" '
    const slideSetAnchor = slideline.querySelector('.slide-set-anchor')
    const slidelineID = slideSetAnchor?.id || slideline.getAttribute('id')
    slideNavigationInsert += 'aria-label="' + slidelineID + ' thumbnails"'
    slideNavigationInsert += '>'

    slideNavigationInsert += '<ol>'

    figures.forEach(function (figure) {
      slideNavigationInsert += '<li>'

      // add thumbnail

      // if no image, use the figure title
      if (figure.querySelector('.figure-images img')) {
        slideNavigationInsert += '<a href="#' + figure.id + '" aria-label="' + figure.id + ' thumbnail">'
        const thumb = figure.querySelector('.figure-images img').cloneNode()
        thumb.removeAttribute('srcset')
        thumb.removeAttribute('sizes')
        slideNavigationInsert += thumb.outerHTML
      } else {
        slideNavigationInsert += '<a href="#' + figure.id + '" class="slide-nav-text-link">'
        // If the user has set text to show in the nav
        let thumbText

        if (figure.querySelector('.slide-nav-text')) {
          const textPlaceholder = figure.querySelector('.slide-nav-text')
          thumbText = textPlaceholder.innerText
          // Delete the placeholder element from the figure
          textPlaceholder.remove()
        } else {
          thumbText = figure.querySelector('.figure-body .title').innerText
          thumbText = ebTruncateText(thumbText, 8)
        }

        slideNavigationInsert += '<span class="slide-thumbnail-text">'
        slideNavigationInsert += thumbText
        slideNavigationInsert += '</span>'
      }

      slideNavigationInsert += '</a>'
      slideNavigationInsert += '</li>'
    })

    slideNavigationInsert += '</ol>'
    slideNavigationInsert += '</nav>'

    if (slideSetAnchor) {
      slideSetAnchor.insertAdjacentHTML('afterend', slideNavigationInsert)
    } else {
      slideline.insertAdjacentHTML('afterbegin', slideNavigationInsert)
    }
  })
}

const ebResetSlides = function (slidelines) {
  slidelines.forEach(function (slideline) {
    // get all the figures, hide them
    const figures = slideline.querySelectorAll('.figure')

    figures.forEach(function (slideline) {
      slideline.classList.add('visuallyhidden')
    })

    // get the slide nav items, reset them
    const slideNavItems = slideline.querySelectorAll('.nav-slides li')
    slideNavItems.forEach(function (slideline) {
      slideline.classList.remove('slide-current')
    })
  })
}

const ebSlidesShowFirstInSlideline = function (slideline) {
  // find the first figure and show it
  const figures = slideline.querySelectorAll('.figure')
  figures[0].classList.remove('visuallyhidden')
}

const ebSlidesShowFirst = function (slidelines) {
  slidelines.forEach(function (slideline) {
    ebSlidesShowFirstInSlideline(slideline)
  })
}

const ebSlidesMarkNavUpToCurrent = function (slideline) {
  const navItems = slideline.querySelectorAll('.nav-slides li')
  let hitCurrent = false

  navItems.forEach(function (navItem) {
    if (hitCurrent) {
      return
    }

    if (navItem.classList.contains('slide-current')) {
      hitCurrent = true
      return
    }

    navItem.classList.add('slide-current')
  })
}

const ebSlidesShow = function (slidelines) {
  // check for hash
  if (!window.location.hash) {
    ebSlidesShowFirst(slidelines)
    return
  }

  let sanitisedTargetHash = decodeURIComponent(window.location.hash.replace(':', '\\:'))
  // check if it starts with a number, after the #
  // (which means querySelector(sanitisedTargetHash) will return an error)
  if (!isNaN(sanitisedTargetHash[1])) {
    ebSlidesShowFirst(slidelines)
    return
  }

  slidelines.forEach(function (slideline) {
    const element = document.querySelector(sanitisedTargetHash)
    const figure = element && element.closest('div.figure')
    // check if hash is in this slideline
    if (!figure || !figure.getAttribute('id') || !slideline.querySelector(sanitisedTargetHash)) {
      ebSlidesShowFirstInSlideline(slideline)
      return
    } else if (!slideline.querySelector('.nav-slides [href="' + sanitisedTargetHash + '"]')) {
      // The hash might belong to a figure caption or title within the slideline
      // Look for the nearest parent figure div and use its hash to open up the slide
      sanitisedTargetHash = '#' + figure.getAttribute('id')
    }

    // show the target slideline
    slideline.querySelector(sanitisedTargetHash)
      .classList.remove('visuallyhidden')

    // reset the slide-current
    slideline.querySelectorAll('.nav-slides li').forEach(function (navItem) {
      navItem.classList.remove('slide-current')
    })

    // mark the current one with slide-current
    const selector = '.nav-slides [href="' + sanitisedTargetHash + '"]'
    const targetLinkElement = slideline.querySelector(selector)
    targetLinkElement.setAttribute('tabindex', 0)
    targetLinkElement.focus()

    const targetParent = targetLinkElement.parentNode
    targetParent.classList.add('slide-current')

    // mark all the ones up to the current one
    ebSlidesMarkNavUpToCurrent(slideline)
  })
}

const ebSlidesKeyDown = function () {
  // listen for key movements
  window.addEventListener('keydown', function (ev) {
    const keyCode = ev.key || ev.which
    const clickedElement = ev.target || ev.srcElement

    // first check whether this element is in a slideline
    if (clickedElement.closest('.slides')) {
      if (document.querySelector('.slides ' + decodeURIComponent(clickedElement.hash))) {
        // Add a check for RTL
        if (document.documentElement.hasAttribute('dir') && document.documentElement.getAttribute('dir') === 'rtl') {
          if ((keyCode === 'ArrowRight' ||
              keyCode === 39 ||
              keyCode === 'ArrowUp' ||
              keyCode === 38) &&
              clickedElement.parentNode.previousElementSibling) {
            ev.preventDefault()
            clickedElement.parentNode.previousElementSibling.querySelector('a').click()
          } else if ((keyCode === 'ArrowLeft' ||
                      keyCode === 37 ||
                      keyCode === 'ArrowDown' ||
                      keyCode === '40') &&
                      clickedElement.parentNode.nextElementSibling) {
            ev.preventDefault()
            clickedElement.parentNode.nextElementSibling.querySelector('a').click()
          }
        } else {
          if ((keyCode === 'ArrowLeft' ||
              keyCode === 37 ||
              keyCode === 'ArrowUp' ||
              keyCode === 38) &&
              clickedElement.parentNode.previousElementSibling) {
            ev.preventDefault()
            clickedElement.parentNode.previousElementSibling.querySelector('a').click()
          } else if ((keyCode === 'ArrowRight' ||
                      keyCode === 39 ||
                      keyCode === 'ArrowDown' ||
                      keyCode === '40') &&
                      clickedElement.parentNode.nextElementSibling) {
            ev.preventDefault()
            clickedElement.parentNode.nextElementSibling.querySelector('a').click()
          }
        }
      }
    }
  })
}

const ebSlidesAlreadyShown = function () {
  // Use event delegation on document.body rather than individual .slides.
  // This avoids DOM manipulation issues from other scripts
  // that can destroy listeners. document.body is never recreated by
  // innerHTML replacement, so its listener always survives.
  document.body.addEventListener('click', function (ev) {
    const navSlide = ev.target.closest('.nav-slides a')
    if (!navSlide) return
    const itsCurrentlyHidden = document.querySelector(navSlide.getAttribute('href')).classList.contains('visuallyhidden')

    // if it's currently shown, stop the anchor's jump
    if (!itsCurrentlyHidden) {
      ev.preventDefault()
    }
  })
}

const ebSlides = function () {
  if (!ebSlideSupports()) {
    return
  }

  // get all the slidelines
  const slidelines = document.querySelectorAll('.slides')

  // move the summary meta
  ebSlidesMoveSummaryMeta(slidelines)

  // build the nav
  ebSlidesBuildNav(slidelines)

  // get, then hide, the figures and slide nav items
  ebResetSlides(slidelines)

  // show slide from hash
  ebSlidesShow(slidelines)

  // prevent jump when clicking already shown slides
  ebSlidesAlreadyShown()

  // listen for hashchanges
  window.addEventListener('hashchange', function () {
    // Re-query slidelines each time to prevent stale references.
    const currentSlidelines = document.querySelectorAll('.slides')

    // get, then hide, the figures and slide nav items
    ebResetSlides(currentSlidelines)

    // show slide from hash
    ebSlidesShow(currentSlidelines)
  })

  // listen for keys
  ebSlidesKeyDown()
}

export default ebSlides
