export function mountSet(root, products) {
  root.setAttribute('aria-labelledby', 'set-title')
  root.innerHTML = `
    <div class="set-panel">
      <h2 id="set-title">Build <em>your</em> set.</h2>
      <form class="set-form" autocomplete="off" novalidate>
        <div class="set-fields">
          <label class="set-field">
            <input id="set-name" type="text" required maxlength="80" aria-label="Name"
              placeholder=" " aria-describedby="set-name-error">
            <span>Name</span>
            <small class="set-message" id="set-name-error" role="alert"></small>
          </label>
          <label class="set-field">
            <input id="set-phone" type="tel" required maxlength="30" aria-label="Phone number"
              placeholder=" " aria-describedby="set-phone-error">
            <span>Phone number</span>
            <small class="set-message" id="set-phone-error" role="alert"></small>
          </label>
          <details class="set-picker">
            <summary aria-describedby="set-warning">
              <span class="set-count" aria-live="polite" aria-atomic="true"></span>
              <span class="set-toggle" aria-hidden="true"></span>
            </summary>
            <fieldset aria-label="Choose your knives" aria-describedby="set-warning">
              ${products.map(p => `
                <label class="set-choice">
                  <input type="checkbox" value="${p.id}">
                  <span class="set-preview" aria-hidden="true"><img src="${p.src}" alt="" style="aspect-ratio:${p.aspect}"></span>
                  <span>${p.name}</span>
                  <small>${p.size}</small>
                  <span class="set-check" aria-hidden="true"></span>
                </label>`).join('')}
            </fieldset>
          </details>
          <p class="set-message" id="set-warning" role="alert"></p>
          <button type="submit" aria-describedby="set-demo">Request a call</button>
        </div>
        <div class="set-result" role="status" tabindex="-1" hidden>
          <p>Your set is ready.</p>
          <span></span>
          <button type="reset">Start over <span aria-hidden="true">↺</span></button>
        </div>
        <p id="set-demo">Demo only. Nothing is sent or saved.</p>
      </form>
    </div>
    <footer class="set-footer">
      <div class="set-signature">
        <div class="set-blade" aria-hidden="true"></div>
        <p>Simple Knives</p>
      </div>
      <div class="set-contact">
        <img src="assets/ribbon.svg" alt="" class="set-logo">
        <a href="mailto:simpleknives@mail.com">simpleknives@mail.com</a>
        <a href="#collection">Collection</a>
        <a href="#top">Back to top <span class="set-arrow" aria-hidden="true"></span></a>
      </div>
    </footer>`

  const form = root.querySelector('form')
  const counter = root.querySelector('.set-count')
  const choices = [...form.querySelectorAll('input[type="checkbox"]')]
  const name = form.querySelector('#set-name')
  const phone = form.querySelector('#set-phone')
  const warning = form.querySelector('#set-warning')
  const fields = form.querySelector('.set-fields')
  const result = form.querySelector('.set-result')
  const selected = () => products.filter((p, index) => choices[index].checked)
  const picker = form.querySelector('.set-picker')
  const toggle = picker.querySelector('summary')
  const chef = new Image()
  chef.alt = ''
  chef.src = products.find(p => p.id === 'chef').src
  root.querySelector('.set-signature .set-blade').append(chef)

  function updateSet() {
    const set = selected()
    counter.textContent = !set.length ? 'Choose your knives'
      : set.length <= 2 ? set.map(p => p.name).join(' · ')
      : `${set.length} knives selected`
  }
  updateSet()

  picker.addEventListener('keydown', event => {
    if (event.key === 'Escape' && picker.open) {
      picker.open = false
      toggle.focus()
    }
  })

  if ('IntersectionObserver' in window) {
    const enter = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        target.classList.toggle('in-view', isIntersecting)
      }
    })
    enter.observe(root.querySelector('.set-panel'))
  }

  function showResult(show) {
    fields.hidden = show
    result.hidden = !show
    picker.open = false
  }

  function error(input, message) {
    input.setAttribute('aria-invalid', String(Boolean(message)))
    form.querySelector(`#${input.id}-error`).textContent = message
  }

  form.addEventListener('input', ({ target }) => {
    if (target.type === 'checkbox') {
      updateSet()
      warning.textContent = ''
    } else {
      error(target, '')
    }
  })

  form.addEventListener('submit', event => {
    event.preventDefault()
    const set = selected()
    const validName = /\p{L}/u.test(name.value)
    const validPhone = /^[+]?\s*[\d(). -]+$/.test(phone.value.trim())
      && /^\d{7,15}$/.test(phone.value.replace(/\D/g, ''))
    warning.textContent = set.length ? '' : 'Select at least one knife.'
    error(name, validName ? '' : 'Enter a name.')
    error(phone, validPhone ? '' : 'Use a number with 7 to 15 digits.')
    if (!validName) return name.focus()
    if (!validPhone) return phone.focus()
    if (!set.length) {
      picker.open = true
      toggle.focus()
      return
    }

    name.value = phone.value = ''
    result.querySelector('span').textContent = set.map(item => item.name).join('\u00a0· ')
    showResult(true)
    result.focus()
  })

  form.addEventListener('reset', () => {
    showResult(false)
    requestAnimationFrame(() => {
      updateSet()
      name.focus()
    })
  })
}
