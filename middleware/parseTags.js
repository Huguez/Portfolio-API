
const parseTags = (req, res, next) => {
    try {
        if (typeof req.body.tags === "string") {
            req.body.tags = JSON.parse(req.body.tags);
        }

        next();
    } catch (error) {
        return res.status(400).json({
            ok: false,
            msg: "Invalid tags format"
        });
    }
};

module.exports = parseTags