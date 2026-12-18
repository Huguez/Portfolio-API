const { Schema, model } = require("mongoose")
const { Tags } = require("../constans/tags")

const ContentItemSchema = Schema({
   type: {
      type: Schema.Types.String,
      enum: ["text", "image", "code", "list", "subtitle", "gallery"],
      required: true,
   },

   content: {
      type: [Schema.Types.String],
      required: function () {
         return ["text", "subtitle", "code"].includes(this.type);
      },
   },

   image: {
      url: {
         type: Schema.Types.String,
         required: function () {
            return this.type === "image";
         },
      },
   },

   items: {
      type: [Schema.Types.String],
      required: function () {
         return this.type === "list";
      },
      default: undefined,
   },
   ordered: {
      type: Schema.Types.Boolean,
      required: function () {
         return this.type === "list";
      },
      default: false,
   },

   gallery: [{
      url: {
         type: Schema.Types.String,
         required: function () {
            return this.type === 'gallery';
         },
      }
   }],

})

const ProjectSchema = Schema({
   title: {
      type: Schema.Types.String,
      required: true,
      trim: true,
      unique: true
   },
   body: {
      type: [ContentItemSchema],
      required: false,
   },
   description: {
      type: Schema.Types.String,
      required: true,
   },
   image: {
      type: Schema.Types.String,
      required: false,
   },
   slung: {
      type: Schema.Types.String,
      required: true,
      unique: true
   },
   tags: {
      type: [Schema.Types.String],
      enum: [Tags.BACKEND, Tags.FRONTEND, Tags.FULLSTACK, Tags.MOVIL],
      required: true,
   }
}, {
   timestamps: true
})

ProjectSchema.method("toJSON", function (doc, ret) {
   const { __v, _id, ...obj } = this.toObject()
   obj.id = _id
   return obj
})

module.exports = model("Project", ProjectSchema) 