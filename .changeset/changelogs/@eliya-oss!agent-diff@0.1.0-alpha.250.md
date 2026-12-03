## 0.1.0-alpha.250

### Patch Changes

- fix(layers): a file a rebuilt stack moves to a new path, with a name renamed in every block, is listed as changed since read from the version marked under its old path, as git's rename detection pairs the two, rather than as a new file.
