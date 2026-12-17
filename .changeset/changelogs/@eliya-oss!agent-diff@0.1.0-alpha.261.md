## 0.1.0-alpha.261

### Patch Changes

- fix(page): a new comment's box closes as the comment shows, instead of staying open beside it until adiff answers.

  <details><summary>What was wrong</summary>

  Enter showed the new comment at once, but its box stayed open with the text until `comment send`
  answered, so on a slow send the comment and its box showed together. The box now closes with the
  send, and opens again with the text when adiff turns the comment down.

  </details>
