/** The review's own state keys in sessionStorage (`review-keep-store.ts`). */
const KEPT_PREFIX = 'review-deck-review|'
/** Past this, the review shows whatever it has: a place that never comes back is not worth a blank page. */
const COVER_MS = 4000

/**
 * A page that kept a review's place hides the review until that place is back: a phone that
 * reopens a closed tab otherwise sees the file list, then "Reading …", then its file. Runs in
 * <head>, before the body paints; `uncover` lifts it.
 */
const RESTORE_SCRIPT = `try{if(Object.keys(sessionStorage).some(function(k){return k.indexOf(${JSON.stringify(KEPT_PREFIX)})===0})){var d=document.documentElement;d.dataset.restoring='';setTimeout(function(){delete d.dataset.restoring},${String(COVER_MS)})}}catch(e){}`

const uncover = () => {
  delete document.documentElement.dataset['restoring']
}

export { RESTORE_SCRIPT, uncover }
