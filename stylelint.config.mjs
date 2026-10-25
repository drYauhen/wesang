// Styles hang on classes only: no tag or id selectors (states via attributes on the
// same element are fine, e.g. .ws-tab[data-selected]). The base layer (:root, body)
// marks its few tag rules with a stylelint-disable comment.
export default {
  rules: {
    'selector-max-type': 0,
    'selector-max-id': 0,
  },
}
