// Embedded tools declare a template by section. Unspecified pages inherit
// the content template. The host owns the outer padding, including on error.
window.pageTemplate = (section) => section?.id === 'home' ? 'tool-home' :
  ['workspace','content','tool-home'].includes(section?.template) ? section.template : 'content'
