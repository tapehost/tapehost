package publish

// externalLog sinks publish progress into tapehost-build job logs when configured.
var externalLog func(string)

// SetExternalLog registers a callback for publish sub-step lines (logging only).
func SetExternalLog(fn func(string)) {
	externalLog = fn
}