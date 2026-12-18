const { Router } = require("express")
const { body, check, param, query } = require("express-validator")
const { v4: uuidv4 } = require("uuid")

const multer = require("multer")

const maxCountPhotos = 15

const storage = multer.diskStorage({
   destination: function (req, file, cb) {
      cb(null, 'public/uploads/')
   },
   filename: function (req, file, cb) {
      const uniqueID = uuidv4()
      const ext = file.originalname.split(".")[1]
      const newFileName = `${uniqueID}.${ext}`
      cb(null, newFileName)
   }
})

const upload = multer({ storage })

const { getAllProjects, getProjectById, createProject, updateProject, deleteProjectById, } = require('../controllers/project')
const validarCampos = require("../middleware/validarCampos")
const parseTags = require("../middleware/parseTags")
const validateJWT = require("../middleware/validateJWT")
const validateBody = require("../middleware/validateBody")

const router = new Router()

router.get("/", [
   query("pages", "pages is invalid").notEmpty().isInt({ min: 1 }),
   query("limit", "pages is invalid").notEmpty().isInt({ min: 1 }),
   query("orderBy", "orderBy is invalid").isString().notEmpty(),
   query("tags", "tags is invalid" ).isArray(),
   query("searchTerm", "search term is invalid" ).isString(),
   query( "date", "date is invalid" ).isObject()
], getAllProjects)

router.get("/:slung", [
   param("slung", "Slug is invalid").isString().notEmpty(),
   validarCampos,
], getProjectById)

router.use(validateJWT);

router.post("/createProject", [
   // body( "body" ).custom( validateBody ),
   upload.any(),
   validarCampos,
], createProject)

router.put("/:id/updateProject", [
   upload.array('photos', maxCountPhotos),
   param("id", "ID is invalid").isMongoId(),
   parseTags,
   // parseBody,
   body("title", "Title is required").isString().notEmpty(),
   body("body", "Body is required").notEmpty(),
   // body( "body" ).custom( validateBody ),
   validarCampos,
], updateProject)

router.delete("/:id/deleteProject", [
   param("id", "ID is invalid").isMongoId(),
   validarCampos,
], deleteProjectById)

module.exports = router