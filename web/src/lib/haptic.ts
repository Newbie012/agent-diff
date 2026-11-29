/**
 * A light tap of the phone's haptic engine, as iOS gives on a switch. Safari has no vibration
 * API, but since iOS 18 it ticks when a switch (`<input type=checkbox switch>`) changes from a
 * tap, so a hidden one is flipped through its label. It works only inside a touch or a click,
 * and does nothing anywhere else (Android has `navigator.vibrate`, used when it is there).
 */
const tapHaptic = () => {
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(1)

    return
  }

  const label = document.createElement('label')

  label.innerHTML = '<input type="checkbox" switch>'
  label.style.display = 'none'
  document.body.append(label)
  label.click()
  label.remove()
}

export { tapHaptic }
