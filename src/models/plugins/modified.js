function lastModified(schema) {
    schema.add({
        lastModified: {type: Date, default: Date.now}
    })

    schema.pre('save', function () {
        this.lastModified = new Date()
    })
}

export default lastModified