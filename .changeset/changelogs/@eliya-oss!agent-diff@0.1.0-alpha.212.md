## 0.1.0-alpha.212

### Patch Changes

- feat(layers): a layer holds two or more sublayers, numbered 2.1 and 2.2, so one big ticket reads as several parts of pull-request size.

  <details><summary>What an agent and a client get</summary>

  In the document a layer carries `layers` where it carried `spans`. `layers set` and `layers show`
  list the sublayers in reading order, each with its `address`, and a `tickets` list with each
  ticket's files, lines and sublayers done. `file review --layer 2.2` marks a file in one sublayer,
  and `comment take` names the sublayer, its address and its ticket.

  </details>

- feat(page): the layers rail shows a ticket as one row with its parts under it, numbered 2.1 and 2.2, and marks a file read in the part it was read in.

  <details><summary>What a reviewer sees</summary>

  The map groups a ticket's parts, its header reads "Layer 2 of 4 · part 2 of 3", and the ticket's
  row counts its parts read ("1/3 parts"). The ticket's intro lists its parts, a part's intro names
  its ticket, and reading a part says "Layer 2.2 read · Next: 2.3 …", or "Layer 2 read" for the last.

  </details>

- feat(layers rail): a ticket is a row of its own with its parts numbered 2.1 and 2.2 under it, and the header, the folded runs and the read message name each part by its address.

  <details><summary>What a reviewer sees</summary>

  The ticket's row counts its files, its lines and how many parts are read, as `1/3 parts`, and
  takes the check once every part is read. The closing key folds a part, then its ticket. The header
  reads `layer 2 of 4 · part 2 of 3  3 of 7 in layer 2.2`, and marking the last file of a part reads
  `Layer 2.2 read · next 2.3 …`. The branch list counts a ticket as one layer.

  </details>
