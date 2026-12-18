const { request, response } = require("express");
const fs = require("fs")
const { upload, destroy, delete_folder, resources } = require("../helpers/cloudinary")
const { uploadProjectPhoto } = require("../helpers/upload-project-photo")
const Project = require("../models/Project")

const getAllProjects = async (req = request, res = response) => {
   try {
      const { pages = 1, limit = 5, orderBy = "Oldest", tags = [], searchTerm = "", date = {} } = req.query;

      let query = {}

      if (searchTerm) {
         const re = new RegExp(searchTerm, 'i')
         query = {
            $or: [
               { title: { $regex: re } },
               { description: { $regex: re } },
            ]
         }
      }

      const dateRange = JSON.parse(date)
      
      if (!!dateRange.to && !!dateRange.from) {
         query = {
            ...query,
            createdAt: {
               $gte: new Date(dateRange.from),
               $lte: new Date(dateRange.to)
            },
         }
      }


     const tagList = tags.split(",").filter(tag => !!tag)

      if (tagList.length > 0) {
         query = {
            ...query,
            tags: { $in: tagList }
         }
      }

      let sort = {}
      switch (orderBy) {
         case "Oldest":
            sort = { createdAt: -1 }
            break;
         case "Newest":
            sort = { createdAt: 1 }
            break;
         case "A - Z":
            sort = { title: -1 }
            break;
         case "Z - A":
            sort = { title: 1 }
            break;
         default:
            sort = { createdAt: -1 }
            break;
      }

      const [projects, count] = await Promise.all([
         Project.find(query).limit(limit * 1).skip((Number(pages) - 1) * Number(limit)).sort(sort),
         Project.find(query).countDocuments()
      ])

      return res.status(200).json({
         ok: true,
         count,
         projects,
      })
   } catch (error) {
      console.log(error);
      return res.status(500).json({
         ok: false,
         msg: "Error - getAllProjects",
      })
   }
}

const getProjectById = async (req = request, res = response) => {
   try {
      const { id } = req.params

      const Project = await Project.findById(id)

      if (!Project) {
         return res.status(404).json({
            ok: false,
            msg: `The Project with id: ${id} is not found`,
         })
      }

      return res.status(200).json({
         ok: true,
         Project,
      })
   } catch (error) {
      console.log(error);
      return res.status(500).json({
         ok: false,
         msg: "Error - getProjectById",
      })
   }
}

const createProject = async (req = request, res = response) => {
   try {
      const { title, description, tags, body } = req.body;

      const [imageAux, ...files] = req.files

      const parsedBody = JSON.parse(body);

      const slung = title
         .toLowerCase()
         .normalize('NFD')
         .replace(/[\u0300-\u036f]/g, '')
         .replace(/\s+/g, '-')
         .replace(/[^\w\s-]/g, '')
         .replace(/[^\w-]+/g, '');

      const newProject = new Project({ title, description, slung, tags: JSON.parse(tags) })

      await newProject.save()

      const ProjectID = newProject._id

      newProject.image = await uploadProjectPhoto(imageAux, ProjectID)

      const contentListPromise = parsedBody.map(async (content) => {
         switch (content.type) {
            case "image":
               const file = files.find((file) => {
                  const match = file.fieldname.match(/^body\[(\d+)\]\[image\]$/);

                  return match && Number(match[1]) === content.subindex;
               });

               if (!file) return content;

               return {
                  ...content,
                  image: {
                     url: await uploadProjectPhoto(file, ProjectID)
                  }
               }

            case "gallery":
               const auxFiles = files.filter((file) => {
                  const match = file.fieldname.match(/^body\[(\d+)\]\[image\]$/);

                  return match && Number(match[1]) === content.subindex;
               });

               if (auxFiles.length === 0) return content;

               return {
                  ...content,
                  gallery: [...await Promise.all(auxFiles.map(async (file) => {
                     return {
                        url: await uploadProjectPhoto(file, ProjectID)
                     }
                  }))]
               }
            default:
               return content;
         }
      })

      const contentList = [...await Promise.all(contentListPromise)]

      newProject.body = contentList

      await newProject.save()

      return res.status(200).json({
         ok: true,
         project: newProject,
      })
   } catch (error) {
      console.log(error);
      return res.status(500).json({
         ok: false,
         msg: "Error - createProject",
      })
   }
}

const updateProject = async (req = request, res = response) => {
   try {
      const { id } = req.params
      const { files } = req
      const { title, body: auxBody } = req.body
      const body = JSON.parse(auxBody)

      const Project = await Project.findById(id)

      if (!Project) {
         return res.status(404).json({
            ok: false,
            msg: `The Project with id: ${id} is not found`,
         })
      }

      // ToDo: possible implementation of helpers for these tasks 
      // delete images and folder from cloudinary
      for (let index = 0; index < Project.body.length; index++) {
         const { type, content } = Project.body[index];

         if (type === "imagenes") {
            for (let i = 0; i < content.length; i++) {
               const element = content[i].split("/")
               const public_id = element.pop().split(".")[0]
               const { result } = await destroy(`portfolio/Projects/${id}/${public_id}`)

               if (result !== 'ok') {
                  return res.status(404).json({
                     ok: false,
                     scope: "line (+/-)141",
                     msg: `Images don't found in path: portfolio/Projects/${id}/${public_id}`
                  })
               }
            }
         }
      }

      //adding new images to cloudinary
      const ProjectID = Project._id

      const prom = files.map(async (img) => {
         try {
            const bitmap = await fs.readFileSync(img.path)
            const b64 = bitmap.toString('base64');

            const data = `data:${img.mimetype};base64,${b64}`

            return upload(data, { folder: `portfolio/Projects/${ProjectID}` }).then(resp => resp.secure_url)
         } catch (error) {
            console.log(error);
            throw new Error("Error - files to Promise map")
         }
      });

      const uploadedImages = await Promise.all(prom)

      Project.body.map((item, index) => {
         if (item.type === "imagenes") {
            item.content = [...uploadedImages]
         } else {
            item.subtitle = (body[index].subtitle ? body[index].subtitle : "")
            item.content = [...body[index].content]
         }
         return item
      })

      Project.title = title

      await Project.save()

      // delete imagenes
      files.forEach(({ path }) => {
         fs.unlink(path, (error) => {
            if (error) {
               throw error
            }
         })
      })

      return res.status(200).json({
         ok: true,
         Project,
      })
   } catch (error) {
      console.log(error);
      return res.status(500).json({
         ok: false,
         msg: "Error - updateProject",
      })
   }
}

const deleteProjectById = async (req = request, res = response) => {
   try {
      const { id } = req.params
      const Project = await Project.findById(id)

      if (!Project) {
         return res.status(404).json({
            ok: false,
            scope: "line (+/-)145",
            msg: `The Project with id: ${id} is not found`,
         })
      }

      for (let index = 0; index < Project.body.length; index++) {
         const { type, content } = Project.body[index];

         if (type === "imagenes") {
            for (let i = 0; i < content.length; i++) {
               const element = content[i].split("/")
               const public_id = element.pop().split(".")[0]
               const { result } = await destroy(`portfolio/Projects/${id}/${public_id}`)

               if (result !== 'ok') {
                  return res.status(404).json({
                     ok: false,
                     scope: "line (+/-)160",
                     msg: `Images don't found in path: portfolio/Projects/${id}/${public_id}`
                  })
               }
            }
         }
      }

      const options = {
         prefix: `portfolio/Projects/${id}`,
         resource_type: "image",
         type: 'upload',
      }

      const { resources: listResources } = await resources(options)
      if (listResources.length > 0) {
         return res.status(400).json({
            ok: false,
            scope: "line (+/-)179",
            msg: `Folder is not empty, path: portfolio/Projects/${id}`
         })
      }

      const { error } = await delete_folder(`portfolio/Projects/${id}`)
      if (error) {
         return res.status(error.http_code).json({
            ok: false,
            scope: "line (+/-)188",
            msg: error.message
         })
      }

      const { deletedCount } = await Project.deleteOne({ _id: id })

      return res.status(200).json({
         ok: true,
         Project: { deletedCount },
      })

   } catch (error) {
      console.log(error);
      return res.status(500).json({
         ok: false,
         msg: "Error - deleteProjectById",
      })
   }
}

module.exports = {
   getAllProjects,
   getProjectById,
   createProject,
   updateProject,
   deleteProjectById,
}