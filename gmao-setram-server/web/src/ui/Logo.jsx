import React from "react";
import {XL_LOGO} from "../excel.js";
import {useMarque} from "../marque.js";
export const Logo=(props)=><img {...props} src={useMarque().logo||XL_LOGO}/>;
