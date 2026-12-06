window.AutoSync = {
  version: 0,
  issued: 0,
  applied: 0,
  changed() { this.version++ },
  ticket() { return { version: this.version, id: ++this.issued } },
  accept(ticket) {
    if (ticket.version !== this.version || ticket.id <= this.applied) return false
    this.applied = ticket.id
    return true
  },
}
