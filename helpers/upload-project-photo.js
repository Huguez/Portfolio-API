const fs = require("fs")
const { upload } = require("./cloudinary")

const uploadProjectPhoto = async (photo, projectID = "" ) => {
   try {
      if (!photo) {
         throw new Error("No photo provided");
      }

      if (!projectID) {
         throw new Error("No projectID provided");
      }

      const bitmap = await fs.readFileSync(photo.path)
      const b64 = bitmap.toString('base64');

      const data = `data:${photo.mimetype};base64,${b64}`

      const resp = await upload(data, { folder: `portfolio/projects/${projectID}/` })

      if (!resp.secure_url) {
         throw new Error("cloudinary failed");
      }

      fs.unlink(photo.path, (error) => {
         if (error) {
            throw error
         }
      })

      return resp.secure_url
   } catch (error) {
      console.log(error);
      throw new Error("Error - uploadProjectPhoto helper");
   }
}

module.exports = {
   uploadProjectPhoto
}