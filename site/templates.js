// Embedded tools declare a template by section. A tool's home uses tool-home
// and other pages use content unless the section names one. The host owns the
// outer padding, including on error. Full gives a map the whole window.
window.pageTemplate = (section) =>
  ['workspace','content','tool-home','full'].includes(section?.template) ? section.template :
  section?.id === 'home' ? 'tool-home' : 'content'
